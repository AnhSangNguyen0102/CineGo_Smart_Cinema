// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProfilePage from './ProfilePage';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import AuthInitializer from '../components/auth/AuthInitializer';
import { useAuthStore } from '../store/authStore';
import * as authApi from '../api/auth';
import * as ordersApi from '../api/orders';

vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));
vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/layout/Footer', () => ({ default: () => null }));

vi.mock('../api/auth', () => ({
  me: vi.fn(),
  updateProfile: vi.fn(),
}));

vi.mock('../api/orders', () => ({
  listMyOrders: vi.fn(),
  cancelOrder: vi.fn(),
}));

const userA = {
  id: 'user-a',
  full_name: 'Customer A',
  email: 'a@example.com',
  phone: '0901111111',
  role: 'customer' as const,
  status: 'active',
  created_at: '2026-11-01T00:00:00Z',
};

const userB = {
  id: 'user-b',
  full_name: 'Customer B',
  email: 'b@example.com',
  phone: '0902222222',
  role: 'customer' as const,
  status: 'active',
  created_at: '2026-11-02T00:00:00Z',
};

function serializeSession(token: string, user: typeof userA) {
  return JSON.stringify({
    state: {
      access_token: token,
      user,
      expires_in: 1800,
      token_expires_at: Date.now() + 1800 * 1000,
      isAuthenticated: true,
    },
    version: 0,
  });
}

function renderProfile() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthInitializer>
        <MemoryRouter initialEntries={['/profile']}>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/login" element={<div>Login Destination</div>} />
          </Routes>
        </MemoryRouter>
      </AuthInitializer>
    </QueryClientProvider>
  );
}

describe('ProfilePage cross-tab session safety', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuthStore.getState().logout();
    window.localStorage.clear();
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    vi.mocked(ordersApi.listMyOrders).mockResolvedValue([]);
  });

  afterEach(() => {
    useAuthStore.getState().logout();
    window.localStorage.clear();
    cleanup();
  });

  it('resets name, phone, and password inputs when cross-tab rehydration adopts a different user', async () => {
    renderProfile();

    const fullNameInput = screen.getByLabelText('Họ và tên') as HTMLInputElement;
    const phoneInput = screen.getByLabelText('Số điện thoại') as HTMLInputElement;
    const currPwInput = screen.getByLabelText('Mật khẩu hiện tại') as HTMLInputElement;
    const newPwInput = screen.getByLabelText('Mật khẩu mới') as HTMLInputElement;
    const confirmPwInput = screen.getByLabelText('Xác nhận mật khẩu mới') as HTMLInputElement;

    expect(fullNameInput.value).toBe('Customer A');
    expect(phoneInput.value).toBe('0901111111');

    fireEvent.change(fullNameInput, { target: { value: 'Edited A' } });
    fireEvent.change(phoneInput, { target: { value: '0999999999' } });
    fireEvent.change(currPwInput, { target: { value: 'OldSecret123' } });
    fireEvent.change(newPwInput, { target: { value: 'NewSecret123' } });
    fireEvent.change(confirmPwInput, { target: { value: 'NewSecret123' } });

    const serializedB = serializeSession('token-b', userB);
    window.localStorage.setItem('cinego_token', serializedB);

    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'cinego_token', newValue: serializedB })
      );
    });

    await waitFor(() => {
      expect(fullNameInput.value).toBe('Customer B');
    });
    expect(phoneInput.value).toBe('0902222222');
    expect(currPwInput.value).toBe('');
    expect(newPwInput.value).toBe('');
    expect(confirmPwInput.value).toBe('');
  });

  it('ignores a stale profile save completion from customer A after the tab adopts customer B', async () => {
    let resolveSaveA!: (u: typeof userA) => void;
    vi.mocked(authApi.updateProfile).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSaveA = resolve;
        })
    );

    renderProfile();

    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Customer A Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(authApi.updateProfile).toHaveBeenCalledWith(
        { full_name: 'Customer A Updated', phone: '0901111111' },
        'token-a'
      );
    });

    // Tab adopts customer B while customer A's PATCH /auth/me is still in flight
    const serializedB = serializeSession('token-b', userB);
    window.localStorage.setItem('cinego_token', serializedB);
    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'cinego_token', newValue: serializedB })
      );
    });

    await waitFor(() => {
      expect(useAuthStore.getState().user?.id).toBe(userB.id);
    });

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    await act(async () => {
      resolveSaveA({ ...userA, full_name: 'Customer A Updated' });
      await Promise.resolve();
    });

    // Customer B's profile and token must remain intact and never paired with customer A
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user?.id).toBe(userB.id);
    expect(useAuthStore.getState().user?.full_name).toBe('Customer B');
    expect(useAuthStore.getState().access_token).toBe('token-b');
    expect(window.localStorage.getItem('cinego_token')).toBe(serializedB);
    expect(screen.queryByText(/Đã cập nhật thông tin hồ sơ thành công/)).toBeNull();

    setItemSpy.mockRestore();
  });

  it('does not log out customer B if customer A password-change response arrives after cross-tab switch', async () => {
    let resolvePwSaveA!: (u: typeof userA) => void;
    vi.mocked(authApi.updateProfile).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePwSaveA = resolve;
        })
    );

    renderProfile();

    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại'), { target: { value: 'OldSecret123' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'NewSecret123' } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), { target: { value: 'NewSecret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(authApi.updateProfile).toHaveBeenCalledWith(
        {
          full_name: 'Customer A',
          phone: '0901111111',
          current_password: 'OldSecret123',
          new_password: 'NewSecret123',
          new_password_confirmation: 'NewSecret123',
        },
        'token-a'
      );
    });

    // Another tab switches session to customer B before the storage event even arrives
    const serializedB = serializeSession('token-b', userB);
    window.localStorage.setItem('cinego_token', serializedB);

    await act(async () => {
      resolvePwSaveA(userA);
      await Promise.resolve();
    });

    expect(screen.queryByText('Login Destination')).toBeNull();
    expect(window.localStorage.getItem('cinego_token')).toBe(serializedB);
    expect(useAuthStore.getState().access_token).toBe('token-b');
    expect(useAuthStore.getState().user?.id).toBe(userB.id);
  });
});

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="login-location">{location.pathname + location.search}</div>;
}

describe('ProfilePage validation and redirect fixes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuthStore.getState().logout();
    window.localStorage.clear();
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    vi.mocked(ordersApi.listMyOrders).mockResolvedValue([]);
  });

  afterEach(() => {
    useAuthStore.getState().logout();
    window.localStorage.clear();
    cleanup();
  });

  it('rejects malformed phone numbers client-side without calling updateProfile', async () => {
    renderProfile();

    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: 'abc@@@123' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    expect(await screen.findByText(/Số điện thoại không hợp lệ/)).not.toBeNull();
    expect(authApi.updateProfile).not.toHaveBeenCalled();
  });

  it('localizes "Current password is incorrect" into Vietnamese', async () => {
    vi.mocked(authApi.updateProfile).mockRejectedValueOnce({
      response: { status: 400, data: { detail: 'Current password is incorrect' } },
      message: 'Current password is incorrect',
    });

    renderProfile();

    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại'), { target: { value: 'WrongPass123' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'NewSecret123' } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), { target: { value: 'NewSecret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    expect(await screen.findByText('Mật khẩu hiện tại không đúng.')).not.toBeNull();
  });

  it('renders a readable error instead of crashing on FastAPI 422 array detail', async () => {
    vi.mocked(authApi.updateProfile).mockRejectedValueOnce({
      response: {
        status: 422,
        data: {
          detail: [
            {
              type: 'string_too_short',
              loc: ['body', 'current_password'],
              msg: 'String should have at least 8 characters',
              input: 'wrong',
              ctx: { min_length: 8 },
            },
          ],
        },
      },
      message: 'body.current_password: String should have at least 8 characters',
    });

    renderProfile();

    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại'), { target: { value: 'wrong' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'NewSecret123' } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), { target: { value: 'NewSecret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    expect(
      await screen.findByText('body.current_password: String should have at least 8 characters')
    ).not.toBeNull();
  });

  it('redirects to /login?reset=1 instead of /login?redirect=%2Fprofile after password change under ProtectedRoute', async () => {
    vi.mocked(authApi.updateProfile).mockResolvedValueOnce(userA);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <MemoryRouter initialEntries={['/profile']}>
            <Routes>
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route path="/login" element={<LocationProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthInitializer>
      </QueryClientProvider>
    );

    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại'), { target: { value: 'OldSecret123' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'NewSecret123' } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), { target: { value: 'NewSecret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    const loc = await screen.findByTestId('login-location');
    expect(loc.textContent).toBe('/login?reset=1');
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
