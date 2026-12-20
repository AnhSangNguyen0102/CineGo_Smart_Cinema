import React, { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { readStoredAccessToken, useAuthStore } from '../../store/authStore';
import { useBookingStore } from '../../store/bookingStore';
import { me } from '../../api/auth';
import { clearCustomerQueryCache } from '../../utils/customerCache';

function resetBookingStateIfPresent(): void {
  const booking = useBookingStore.getState();
  if (
    booking.showtime !== null ||
    booking.selectedSeats.length > 0 ||
    booking.holdIds.length > 0 ||
    booking.expiresAt !== null ||
    booking.orderId !== null
  ) {
    booking.reset();
  }
}

export const AuthInitializer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const { access_token, user, logout, setUser } = useAuthStore();
  const userId = user?.id ?? null;
  const prevUserIdRef = useRef<string | null>(userId);
  const prevTokenRef = useRef<string | null>(access_token);

  // Evict all customer-private React Query cache entries (and any prior user's
  // booking holds/order state) whenever the active account logs out, expires,
  // or switches to another user in the same browser.
  useEffect(() => {
    if (prevUserIdRef.current !== userId || prevTokenRef.current !== access_token) {
      if (prevUserIdRef.current !== null && prevUserIdRef.current !== userId) {
        resetBookingStateIfPresent();
      }
      clearCustomerQueryCache(queryClient, userId);
      prevUserIdRef.current = userId;
      prevTokenRef.current = access_token;
    }
  }, [userId, access_token, queryClient]);

  // Keep auth state synchronized with current localStorage without replaying destructive
  // logout writes that could overwrite a newer sign-in from another tab.
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea && event.storageArea !== window.localStorage) {
        return;
      }
      if (event.key !== 'cinego_token' && event.key !== 'access_token' && event.key !== null) {
        return;
      }

      const prevState = useAuthStore.getState();
      const prevUserId = prevState.user?.id ?? null;
      const prevToken = prevState.access_token;

      const syncCache = () => {
        const nextState = useAuthStore.getState();
        const nextUserId = nextState.user?.id ?? null;
        const nextToken = nextState.access_token;
        if (prevUserId !== nextUserId || prevToken !== nextToken) {
          if (prevUserId !== null && prevUserId !== nextUserId) {
            resetBookingStateIfPresent();
          }
          clearCustomerQueryCache(queryClient, nextUserId);
          prevUserIdRef.current = nextUserId;
          prevTokenRef.current = nextToken;
        }
      };

      const rehydration = useAuthStore.persist?.rehydrate?.();
      if (rehydration && typeof (rehydration as Promise<void>).then === 'function') {
        void (rehydration as Promise<void>).then(syncCache);
      } else {
        syncCache();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [queryClient]);

  useEffect(() => {
    const { access_token: targetToken, token_expires_at: targetExpiresAt } =
      useAuthStore.getState();

    // If no token, nothing to revalidate
    if (!targetToken) return;

    // If token is already expired, log out unless another tab already signed into a newer session
    if (targetExpiresAt && Date.now() >= targetExpiresAt) {
      const storedToken = readStoredAccessToken();
      if (storedToken && storedToken !== targetToken) {
        void useAuthStore.persist?.rehydrate?.();
        return;
      }
      resetBookingStateIfPresent();
      clearCustomerQueryCache(queryClient);
      logout();
      return;
    }

    let cancelled = false;
    // Call GET /auth/me to re-validate session with backend
    me()
      .then((userData) => {
        if (cancelled || useAuthStore.getState().access_token !== targetToken) {
          return;
        }
        // Verify shared localStorage still holds the same token before persisting the
        // refreshed profile; if another tab already signed in or logged out before this
        // tab processed its storage event, adopt current storage instead of overwriting it.
        if (readStoredAccessToken() !== targetToken) {
          void useAuthStore.persist?.rehydrate?.();
          return;
        }
        setUser(userData, targetToken);
      })
      .catch((error) => {
        if (cancelled || useAuthStore.getState().access_token !== targetToken) {
          return;
        }
        if (readStoredAccessToken() !== targetToken) {
          void useAuthStore.persist?.rehydrate?.();
          return;
        }
        console.warn('Session revalidation failed, logging out:', error);
        resetBookingStateIfPresent();
        clearCustomerQueryCache(queryClient);
        logout();
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <>{children}</>;
};

export default AuthInitializer;
