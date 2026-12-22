// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ResetPasswordPage from './ResetPasswordPage';
import * as authApi from '../api/auth';

vi.mock('../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));

describe('ResetPasswordPage', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('rejects a short reset token client-side without crashing', async () => {
    const spy = vi.spyOn(authApi, 'confirmPasswordReset');
    render(
      <MemoryRouter initialEntries={['/reset-password']}>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Mã đặt lại mật khẩu'), {
      target: { value: 'INVALID_TOKEN_123' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), {
      target: { value: 'ValidPass123' },
    });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'ValidPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }));

    expect(
      await screen.findByText('Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.')
    ).toBeDefined();
    expect(spy).not.toHaveBeenCalled();
  });

  it('renders a readable error when backend returns a 422 array detail', async () => {
    vi.spyOn(authApi, 'confirmPasswordReset').mockRejectedValueOnce({
      response: {
        status: 422,
        data: {
          detail: [{ loc: ['body', 'token'], msg: 'String should have at least 32 characters' }],
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/reset-password']}>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Mã đặt lại mật khẩu'), {
      target: { value: 'a'.repeat(36) },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), {
      target: { value: 'ValidPass123' },
    });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'ValidPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }));

    expect(
      await screen.findByText('token: String should have at least 32 characters')
    ).toBeDefined();
  });
});
