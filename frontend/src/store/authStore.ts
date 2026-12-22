import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { TokenResponse, UserPublic } from '../types/auth';

export interface AuthState {
  access_token: string | null;
  user: UserPublic | null;
  expires_in: number | null;
  token_expires_at: number | null;
  isAuthenticated: boolean;
  /** True when the session ended because the token expired or was rejected (not a manual logout). */
  sessionExpired: boolean;
  /** Transient flag set right after a user-initiated password change so ProtectedRoute redirects to /login?reset=1. */
  passwordChanged: boolean;
  login: (data: TokenResponse) => void;
  logout: (options?: { passwordChanged?: boolean }) => void;
  clearPasswordChanged: () => void;
  expireSession: () => void;
  setUser: (user: UserPublic | null, expectedToken?: string) => void;
  isTokenExpired: () => boolean;
}

const LOGGED_OUT_SLICE = {
  access_token: null,
  user: null,
  expires_in: null,
  token_expires_at: null,
  isAuthenticated: false,
  sessionExpired: false,
  passwordChanged: false,
} as const;

export function readRawStoredAccessToken(): string | null {
  try {
    const raw = localStorage.getItem('cinego_token');
    if (!raw) return null;
    if (!raw.startsWith('{')) return raw;
    const parsed = JSON.parse(raw);
    const state = parsed?.state ?? parsed;
    return typeof state?.access_token === 'string' ? state.access_token : null;
  } catch {
    return null;
  }
}

export function readStoredAccessToken(): string | null {
  try {
    const raw = localStorage.getItem('cinego_token');
    if (!raw) return null;
    if (!raw.startsWith('{')) return raw;
    const parsed = JSON.parse(raw);
    const state = parsed?.state ?? parsed;
    const token = typeof state?.access_token === 'string' ? state.access_token : null;
    const expiresAt = typeof state?.token_expires_at === 'number' ? state.token_expires_at : null;
    if (!token || (expiresAt && Date.now() >= expiresAt)) {
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

const baseStorage = createJSONStorage<AuthState>(() => localStorage);
const safeAuthStorage = baseStorage
  ? {
      ...baseStorage,
      getItem: (name: string) => {
        try {
          return baseStorage.getItem(name);
        } catch {
          return null;
        }
      },
    }
  : undefined;

function isSameUserProfile(a: UserPublic | null, b: UserPublic | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.full_name === b.full_name &&
    a.email === b.email &&
    a.phone === b.phone &&
    a.role === b.role &&
    a.status === b.status &&
    a.created_at === b.created_at
  );
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      ...LOGGED_OUT_SLICE,

      login: (data: TokenResponse) => {
        const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 1800;
        const tokenExpiresAt = Date.now() + expiresInSec * 1000;
        set({
          access_token: data.access_token,
          user: data.user,
          expires_in: expiresInSec,
          token_expires_at: tokenExpiresAt,
          isAuthenticated: true,
          sessionExpired: false,
          passwordChanged: false,
        });
      },

      logout: (options?: { passwordChanged?: boolean }) => {
        set({
          ...LOGGED_OUT_SLICE,
          passwordChanged: Boolean(options?.passwordChanged),
        });
      },

      clearPasswordChanged: () => {
        set({ passwordChanged: false });
      },

      expireSession: () => {
        // Only flag an expiry when there actually was a session to lose.
        const hadSession = Boolean(get().access_token);
        set({
          ...LOGGED_OUT_SLICE,
          sessionExpired: hadSession || get().sessionExpired,
        });
      },

      setUser: (user: UserPublic | null, expectedToken?: string) => {
        const currentState = get();
        const currentToken = currentState.access_token;
        if (expectedToken !== undefined) {
          // Refuse to persist a profile update if the tab or shared storage has already
          // moved on to a different session (or logged out).
          if (currentToken !== expectedToken || readStoredAccessToken() !== expectedToken) {
            return;
          }
        } else if (user !== null) {
          // Even without an explicit expectedToken, never write a profile against a missing
          // or superseded session.
          if (!currentToken || readStoredAccessToken() !== currentToken) {
            return;
          }
        }
        if (user !== null && currentState.user && currentState.user.id !== user.id) {
          // Never pair a profile belonging to one account with another account's active token.
          return;
        }
        const nextAuthenticated = Boolean(user && currentToken && !currentState.isTokenExpired());
        if (
          expectedToken !== undefined &&
          currentState.isAuthenticated === nextAuthenticated &&
          isSameUserProfile(currentState.user, user)
        ) {
          return;
        }
        set({
          user,
          isAuthenticated: nextAuthenticated,
        });
      },

      isTokenExpired: () => {
        const { token_expires_at } = get();
        return Boolean(token_expires_at && Date.now() >= token_expires_at);
      },
    }),
    {
      name: 'cinego_token',
      storage: safeAuthStorage,
      partialize: (state) =>
        ({
          access_token: state.access_token,
          user: state.user,
          expires_in: state.expires_in,
          token_expires_at: state.token_expires_at,
          isAuthenticated: state.isAuthenticated,
          sessionExpired: state.sessionExpired,
        }) as AuthState,
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<AuthState> | undefined;
        const access_token = persisted?.access_token ?? null;
        const user = persisted?.user ?? null;
        const expires_in = persisted?.expires_in ?? null;
        const token_expires_at = persisted?.token_expires_at ?? null;
        const isExpired = Boolean(token_expires_at && Date.now() >= token_expires_at);

        if (!access_token || !user || isExpired) {
          return {
            ...currentState,
            ...LOGGED_OUT_SLICE,
            sessionExpired: Boolean(
              (access_token && isExpired) || (!access_token && persisted?.sessionExpired)
            ),
          };
        }

        return {
          ...currentState,
          access_token,
          user,
          expires_in,
          token_expires_at,
          isAuthenticated: true,
          sessionExpired: false,
          passwordChanged: false,
        };
      },
    }
  )
);

export const authStore = useAuthStore;
export default useAuthStore;
