import React, { useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';
import { me } from '../../api/auth';

export const AuthInitializer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const access_token = useAuthStore((state) => state.access_token);
  const token_expires_at = useAuthStore((state) => state.token_expires_at);

  // Re-validate a stored session with the backend once on startup.
  useEffect(() => {
    const { access_token: token, isTokenExpired, expireSession, setUser } = useAuthStore.getState();
    if (!token) return;

    if (isTokenExpired()) {
      expireSession();
      return;
    }

    me()
      .then((userData) => {
        setUser(userData);
      })
      .catch((error) => {
        console.warn('Session revalidation failed, logging out:', error);
        expireSession();
      });
  }, []);

  // End the session the moment the token expires, instead of letting the UI keep showing the
  // user as signed in until the next protected API call fails (e.g. mid-booking).
  useEffect(() => {
    if (!access_token || !token_expires_at) return;

    const checkExpiry = () => {
      const state = useAuthStore.getState();
      if (state.access_token && state.isTokenExpired()) {
        state.expireSession();
      }
    };

    const delay = Math.max(0, token_expires_at - Date.now());
    // setTimeout cannot hold more than ~24.8 days; tokens live minutes, but stay safe.
    const timer = window.setTimeout(checkExpiry, Math.min(delay, 2_147_483_647));

    // Background tabs throttle timers and laptops sleep, so re-check when the tab comes back.
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkExpiry();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', checkExpiry);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', checkExpiry);
    };
  }, [access_token, token_expires_at]);

  return <>{children}</>;
};

export default AuthInitializer;
