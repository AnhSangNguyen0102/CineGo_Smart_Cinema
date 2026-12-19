import React, { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { me } from '../../api/auth';
import { clearCustomerQueryCache } from '../../utils/customerCache';

export const AuthInitializer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const { access_token, token_expires_at, user, logout, setUser } = useAuthStore();
  const userId = user?.id ?? null;
  const prevUserIdRef = useRef<string | null>(userId);
  const prevTokenRef = useRef<string | null>(access_token);

  // Evict all customer-private React Query cache entries whenever the active account
  // logs out, expires, or switches to another user in the same browser.
  useEffect(() => {
    if (prevUserIdRef.current !== userId || prevTokenRef.current !== access_token) {
      clearCustomerQueryCache(queryClient, userId);
      prevUserIdRef.current = userId;
      prevTokenRef.current = access_token;
    }
  }, [userId, access_token, queryClient]);

  // Keep auth state synchronized if another tab in the same browser logs out or switches accounts.
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== 'cinego_token' && event.key !== 'access_token' && event.key !== null) {
        return;
      }
      clearCustomerQueryCache(queryClient);
      if (event.key === 'cinego_token' && event.newValue === null) {
        useAuthStore.getState().logout();
      } else {
        void useAuthStore.persist?.rehydrate?.();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [queryClient]);

  useEffect(() => {
    // If no token, nothing to revalidate
    if (!access_token) return;

    // If token is already expired, log out immediately
    if (token_expires_at && Date.now() >= token_expires_at) {
      clearCustomerQueryCache(queryClient);
      logout();
      return;
    }

    let cancelled = false;
    // Call GET /auth/me to re-validate session with backend
    me()
      .then((userData) => {
        if (!cancelled) {
          setUser(userData);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.warn('Session revalidation failed, logging out:', error);
          clearCustomerQueryCache(queryClient);
          logout();
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <>{children}</>;
};

export default AuthInitializer;
