// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useAuthStore } from './authStore';
import { TokenResponse, UserPublic } from '../types/auth';

const mockUser: UserPublic = {
  id: 'user-uuid-123',
  full_name: 'John Doe',
  email: 'john@example.com',
  phone: '0901234567',
  role: 'customer',
  status: 'active',
  created_at: '2026-10-26T10:00:00Z',
};

const mockTokenResponse: TokenResponse = {
  access_token: 'mock-jwt-token-abc',
  token_type: 'bearer',
  expires_in: 1800,
  user: mockUser,
};

describe('authStore', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
    window.localStorage.clear();
  });

  it('initializes with unauthenticated state', () => {
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.access_token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.token_expires_at).toBeNull();
  });

  it('updates state on login and sets token_expires_at', () => {
    const now = 1700000000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    useAuthStore.getState().login(mockTokenResponse);

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.access_token).toBe('mock-jwt-token-abc');
    expect(state.user).toEqual(mockUser);
    expect(state.expires_in).toBe(1800);
    expect(state.token_expires_at).toBe(now + 1800 * 1000);
    expect(state.isTokenExpired()).toBe(false);

    vi.restoreAllMocks();
  });

  it('detects expired token via isTokenExpired', () => {
    const now = 1700000000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    useAuthStore.getState().login(mockTokenResponse);

    // Fast-forward past expiry
    vi.spyOn(Date, 'now').mockReturnValue(now + 1801 * 1000);

    const state = useAuthStore.getState();
    expect(state.isTokenExpired()).toBe(true);

    vi.restoreAllMocks();
  });

  it('clears state on logout', () => {
    useAuthStore.getState().login(mockTokenResponse);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.access_token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.token_expires_at).toBeNull();
  });

  it('updates user via setUser', () => {
    useAuthStore.getState().login(mockTokenResponse);

    const updatedUser: UserPublic = {
      ...mockUser,
      full_name: 'Jane Doe',
    };

    useAuthStore.getState().setUser(updatedUser);

    const state = useAuthStore.getState();
    expect(state.user?.full_name).toBe('Jane Doe');
    expect(state.isAuthenticated).toBe(true);
  });

  it('refuses to pair a different account profile with the active token even without expectedToken', () => {
    useAuthStore.getState().login(mockTokenResponse);

    const otherUser: UserPublic = {
      ...mockUser,
      id: 'user-uuid-other',
      full_name: 'Other Person',
      email: 'other@example.com',
    };

    useAuthStore.getState().setUser(otherUser);

    const state = useAuthStore.getState();
    expect(state.user?.id).toBe(mockUser.id);
    expect(state.user?.full_name).toBe(mockUser.full_name);
    expect(state.access_token).toBe('mock-jwt-token-abc');
  });

  it('refuses to persist setUser when localStorage has already switched to another session', () => {
    useAuthStore.getState().login(mockTokenResponse);

    const otherSession = JSON.stringify({
      state: {
        access_token: 'token-b',
        user: { ...mockUser, id: 'user-b', full_name: 'Customer B', email: 'b@example.com' },
        expires_in: 1800,
        token_expires_at: Date.now() + 1800 * 1000,
        isAuthenticated: true,
      },
      version: 0,
    });
    window.localStorage.setItem('cinego_token', otherSession);

    useAuthStore.getState().setUser({ ...mockUser, full_name: 'Stale Update A' });

    expect(window.localStorage.getItem('cinego_token')).toBe(otherSession);
    expect(useAuthStore.getState().user?.full_name).toBe(mockUser.full_name);
  });

  it('expireSession clears the session and flags it as expired', () => {
    useAuthStore.getState().login(mockTokenResponse);
    useAuthStore.getState().expireSession();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.access_token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.sessionExpired).toBe(true);
  });

  it('expireSession without a session does not flag an expiry', () => {
    useAuthStore.getState().expireSession();
    expect(useAuthStore.getState().sessionExpired).toBe(false);
  });

  it('login and manual logout clear the expired flag', () => {
    useAuthStore.getState().login(mockTokenResponse);
    useAuthStore.getState().expireSession();
    useAuthStore.getState().login(mockTokenResponse);
    expect(useAuthStore.getState().sessionExpired).toBe(false);

    useAuthStore.getState().expireSession();
    useAuthStore.getState().logout();
    expect(useAuthStore.getState().sessionExpired).toBe(false);
  });

  it('rehydrating an expired stored session clears auth and flags sessionExpired', async () => {
    window.localStorage.setItem(
      'cinego_token',
      JSON.stringify({
        state: {
          access_token: 'expired-token',
          user: mockUser,
          expires_in: 1800,
          token_expires_at: Date.now() - 1000,
          isAuthenticated: true,
          sessionExpired: false,
        },
        version: 0,
      })
    );

    await useAuthStore.persist.rehydrate();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.access_token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.sessionExpired).toBe(true);
  });
});
