// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AxiosMockAdapter from 'axios-mock-adapter';
import AuthInitializer from './AuthInitializer';
import { useAuthStore } from '../../store/authStore';
import { useBookingStore } from '../../store/bookingStore';
import * as authApi from '../../api/auth';
import apiClient from '../../api/client';
import {
  myOrdersQueryKey,
  myTicketsQueryKey,
  orderDetailQueryKey,
  ticketDetailQueryKey,
} from '../../utils/customerCache';

vi.mock('../../api/auth', () => ({
  me: vi.fn(),
}));

const userA = {
  id: 'user-a',
  full_name: 'Customer A',
  email: 'a@example.com',
  phone: null,
  role: 'customer' as const,
  status: 'active',
  created_at: '2026-11-01T00:00:00Z',
};

const userB = {
  id: 'user-b',
  full_name: 'Customer B',
  email: 'b@example.com',
  phone: null,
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

function seedCustomerCaches(queryClient: QueryClient, userId: string) {
  queryClient.setQueryData(myOrdersQueryKey(userId, 1, 20), [{ id: 'o1' }]);
  queryClient.setQueryData(orderDetailQueryKey(userId, 'o1'), { id: 'o1' });
  queryClient.setQueryData(myTicketsQueryKey(userId), { pages: [[]], pageParams: [1] });
  queryClient.setQueryData(ticketDetailQueryKey(userId, 'TK1'), { ticket_code: 'TK1' });
}

describe('AuthInitializer & session synchronization', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 60_000 } },
    });
    useAuthStore.getState().logout();
    window.localStorage.clear();
  });

  afterEach(() => {
    useAuthStore.getState().logout();
    useBookingStore.getState().reset();
    window.localStorage.clear();
    cleanup();
  });

  it('logs out in memory and clears customer caches when localStorage.clear() fires event.key === null without writing back to localStorage', async () => {
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    seedCustomerCaches(queryClient, userA.id);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    window.localStorage.clear();
    setItemSpy.mockClear();

    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: null, newValue: null }));
    });

    await waitFor(() => {
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
    });
    expect(useAuthStore.getState().access_token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(myOrdersQueryKey(userA.id, 1, 20))).toBeUndefined();
    expect(queryClient.getQueryData(orderDetailQueryKey(userA.id, 'o1'))).toBeUndefined();
    expect(queryClient.getQueryData(myTicketsQueryKey(userA.id))).toBeUndefined();
    expect(queryClient.getQueryData(ticketDetailQueryKey(userA.id, 'TK1'))).toBeUndefined();

    setItemSpy.mockRestore();
  });

  it('logs out in memory when cinego_token is removed and storage stays empty without writing back', async () => {
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    seedCustomerCaches(queryClient, userA.id);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    window.localStorage.removeItem('cinego_token');
    setItemSpy.mockClear();

    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'cinego_token', newValue: null }));
    });

    await waitFor(() => {
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
    });
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(ticketDetailQueryKey(userA.id, 'TK1'))).toBeUndefined();

    setItemSpy.mockRestore();
  });

  it('adopts a newer sign-in from localStorage instead of replaying logout on a delayed removal event', async () => {
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    seedCustomerCaches(queryClient, userA.id);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    // Another tab removed cinego_token and then signed in as userB before this tab processed the removal event
    const serializedB = serializeSession('token-b', userB);
    window.localStorage.setItem('cinego_token', serializedB);
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'cinego_token', newValue: null }));
    });

    await waitFor(() => {
      expect(useAuthStore.getState().user?.id).toBe(userB.id);
    });
    expect(useAuthStore.getState().access_token).toBe('token-b');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('cinego_token')).toBe(serializedB);
    expect(queryClient.getQueryData(myOrdersQueryKey(userA.id, 1, 20))).toBeUndefined();

    setItemSpy.mockRestore();
  });

  it('ignores stale mount-time me() resolution after the tab adopts session B', async () => {
    let resolveMeA!: (u: typeof userA) => void;
    vi.mocked(authApi.me).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveMeA = resolve;
        })
    );

    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    // Tab adopts session B via storage event while A's me() is still pending
    window.localStorage.setItem('cinego_token', serializeSession('token-b', userB));
    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'cinego_token',
          newValue: window.localStorage.getItem('cinego_token'),
        })
      );
    });

    expect(useAuthStore.getState().user?.id).toBe(userB.id);
    expect(useAuthStore.getState().access_token).toBe('token-b');

    // Now stale me() for A resolves
    await act(async () => {
      resolveMeA(userA);
      await Promise.resolve();
    });

    // Session B's profile and token must remain intact
    expect(useAuthStore.getState().user?.id).toBe(userB.id);
    expect(useAuthStore.getState().access_token).toBe('token-b');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('does not write stale profile A back to shared localStorage if account B signed in before the storage event arrived', async () => {
    let resolveMeA!: (u: typeof userA) => void;
    vi.mocked(authApi.me).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveMeA = resolve;
        })
    );

    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    // Account B signs in from another tab, updating localStorage BEFORE this tab handles the storage event
    const serializedB = serializeSession('token-b', userB);
    window.localStorage.setItem('cinego_token', serializedB);
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    // Now account A's me() resolves with updated profile A while tab-local state still has token-a
    await act(async () => {
      resolveMeA({ ...userA, full_name: 'Updated Customer A' });
      await Promise.resolve();
    });

    // Must NEVER write A back to localStorage, and must adopt B from storage instead
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('cinego_token')).toBe(serializedB);
    expect(useAuthStore.getState().access_token).toBe('token-b');
    expect(useAuthStore.getState().user?.id).toBe(userB.id);

    setItemSpy.mockRestore();
  });

  it('ignores stale mount-time me() rejection after the tab adopts session B', async () => {
    let rejectMeA!: (err: Error) => void;
    vi.mocked(authApi.me).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectMeA = reject;
        })
    );

    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    // Tab adopts session B
    window.localStorage.setItem('cinego_token', serializeSession('token-b', userB));
    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'cinego_token',
          newValue: window.localStorage.getItem('cinego_token'),
        })
      );
    });

    seedCustomerCaches(queryClient, userB.id);

    await act(async () => {
      rejectMeA(new Error('401 Unauthorized'));
      await Promise.resolve();
    });

    expect(useAuthStore.getState().user?.id).toBe(userB.id);
    expect(useAuthStore.getState().access_token).toBe('token-b');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(queryClient.getQueryData(myOrdersQueryKey(userB.id, 1, 20))).toEqual([{ id: 'o1' }]);
  });

  it('binds apiClient Authorization header to the tab authStore and prevents stale 401 from clobbering a newer login', async () => {
    const mock = new AxiosMockAdapter(apiClient);
    try {
      useAuthStore.getState().login({
        access_token: 'token-a',
        token_type: 'bearer',
        expires_in: 1800,
        user: userA,
      });

      // Another tab writes userB into localStorage BEFORE this tab handles the storage event
      const serializedB = serializeSession('token-b', userB);
      window.localStorage.setItem('cinego_token', serializedB);

      let capturedAuthHeader: unknown;
      mock.onGet('/orders').reply((config) => {
        capturedAuthHeader = config.headers?.Authorization;
        return [401, { detail: 'Session revoked' }];
      });

      await expect(apiClient.get('/orders')).rejects.toThrow('Session revoked');

      // Request used this tab's bound token-a (not out-of-sync token-b from localStorage)
      expect(capturedAuthHeader).toBe('Bearer token-a');
      // 401 saw newer token-b in localStorage and adopted it instead of calling expireSession()
      expect(window.localStorage.getItem('cinego_token')).toBe(serializedB);
      expect(useAuthStore.getState().access_token).toBe('token-b');
      expect(useAuthStore.getState().user?.id).toBe(userB.id);
      expect(useAuthStore.getState().sessionExpired).toBe(false);
    } finally {
      mock.restore();
    }
  });

  it('flags sessionExpired on a 401 for the active session when localStorage still holds that token', async () => {
    const mock = new AxiosMockAdapter(apiClient);
    try {
      useAuthStore.getState().login({
        access_token: 'token-a',
        token_type: 'bearer',
        expires_in: 1800,
        user: userA,
      });

      mock.onGet('/orders').reply(401, { detail: 'Session revoked' });

      await expect(apiClient.get('/orders')).rejects.toThrow('Session revoked');

      const state = useAuthStore.getState();
      expect(state.isAuthenticated).toBe(false);
      expect(state.access_token).toBeNull();
      expect(state.sessionExpired).toBe(true);
    } finally {
      mock.restore();
    }
  });

  it('expires the session on focus when token_expires_at has passed, clearing caches and booking state', async () => {
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    seedCustomerCaches(queryClient, userA.id);
    useBookingStore.getState().setOrderId('ord-a');

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1805 * 1000);
    try {
      await act(async () => {
        window.dispatchEvent(new Event('focus'));
      });

      await waitFor(() => {
        expect(useAuthStore.getState().isAuthenticated).toBe(false);
      });
      expect(useAuthStore.getState().sessionExpired).toBe(true);
      expect(useBookingStore.getState().orderId).toBeNull();
      expect(queryClient.getQueryData(myOrdersQueryKey(userA.id, 1, 20))).toBeUndefined();
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('adopts a newer tab session on focus expiry check instead of overwriting localStorage', async () => {
    const baseNow = Date.now();
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    // Another tab signed in as userB with a fresh token valid well past token-a's expiry
    const serializedB = JSON.stringify({
      state: {
        access_token: 'token-b',
        user: userB,
        expires_in: 3600,
        token_expires_at: baseNow + 3600 * 1000,
        isAuthenticated: true,
        sessionExpired: false,
      },
      version: 0,
    });
    window.localStorage.setItem('cinego_token', serializedB);

    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseNow + 1805 * 1000);
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    try {
      await act(async () => {
        window.dispatchEvent(new Event('focus'));
      });

      await waitFor(() => {
        expect(useAuthStore.getState().user?.id).toBe(userB.id);
      });
      expect(useAuthStore.getState().access_token).toBe('token-b');
      expect(useAuthStore.getState().sessionExpired).toBe(false);
      expect(setItemSpy).not.toHaveBeenCalled();
      expect(window.localStorage.getItem('cinego_token')).toBe(serializedB);
    } finally {
      setItemSpy.mockRestore();
      nowSpy.mockRestore();
    }
  });

  it('captures Authorization synchronously at request invocation so switching to account B before microtasks flush cannot swap the token', async () => {
    const mock = new AxiosMockAdapter(apiClient);
    try {
      useAuthStore.getState().login({
        access_token: 'token-a',
        token_type: 'bearer',
        expires_in: 1800,
        user: userA,
      });

      let capturedAuthHeader: unknown;
      mock.onPatch('/auth/me').reply((config) => {
        capturedAuthHeader = config.headers?.Authorization;
        return [200, userA];
      });

      // Invoke request under account A, then synchronously switch store to account B
      // BEFORE any microtask runs. Synchronous request interceptor must bind token-a.
      const pendingRequest = apiClient.patch('/auth/me', { full_name: 'Customer A Edited' });
      useAuthStore.getState().login({
        access_token: 'token-b',
        token_type: 'bearer',
        expires_in: 1800,
        user: userB,
      });

      await pendingRequest;
      expect(capturedAuthHeader).toBe('Bearer token-a');
    } finally {
      mock.restore();
    }
  });

  it('resets bookingStore when switching from one authenticated user to another, while preserving guest showtime selection on login', async () => {
    const sampleShowtime = {
      id: 'st-1',
      movieTitle: 'Inception',
      cinemaName: 'CineGo',
      hallName: 'Hall 1',
      startAt: '2026-11-25T19:00:00Z',
    };

    // 1. Guest picks a showtime, then logs in as userA -> showtime is preserved
    useBookingStore.getState().setShowtime(sampleShowtime);
    vi.mocked(authApi.me).mockResolvedValue(userA);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthInitializer>
          <div>App</div>
        </AuthInitializer>
      </QueryClientProvider>
    );

    await act(async () => {
      useAuthStore.getState().login({
        access_token: 'token-a',
        token_type: 'bearer',
        expires_in: 1800,
        user: userA,
      });
    });
    expect(useBookingStore.getState().showtime?.id).toBe('st-1');

    // 2. UserA holds seats and creates an order, then cross-tab adopts userB -> bookingStore resets
    useBookingStore.getState().setHolds(['hold-a'], '2026-11-25T19:05:00Z');
    useBookingStore.getState().setOrderId('ord-a');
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
    expect(useBookingStore.getState().showtime).toBeNull();
    expect(useBookingStore.getState().holdIds).toEqual([]);
    expect(useBookingStore.getState().orderId).toBeNull();
  });
});
