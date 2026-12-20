import type { QueryClient } from '@tanstack/react-query';

export const CUSTOMER_CACHE_PREFIXES = [
  ['my-orders'],
  ['order-detail'],
  ['my-tickets'],
  ['ticket-detail'],
] as const;

const CUSTOMER_CACHE_PREFIX_SET = new Set<string>(
  CUSTOMER_CACHE_PREFIXES.map(([prefix]) => prefix)
);

export function myOrdersQueryKey(userId: string | null, page: number, pageSize: number) {
  return ['my-orders', userId, page, pageSize] as const;
}

export function orderDetailQueryKey(userId: string | null, orderId: string | undefined) {
  return ['order-detail', userId, orderId] as const;
}

export function myTicketsQueryKey(userId: string | null) {
  return ['my-tickets', userId] as const;
}

export function ticketDetailQueryKey(userId: string | null, ticketCode: string | null) {
  return ['ticket-detail', userId, ticketCode] as const;
}

/**
 * Cancel in-flight customer-private requests and evict cached data so a previous
 * customer's orders or tickets are never exposed after logout or account switch.
 * Pass `keepUserId` when transitioning directly to a new user so their freshly
 * started queries are preserved while all prior accounts' entries are evicted.
 */
export function clearCustomerQueryCache(
  queryClient: QueryClient,
  keepUserId?: string | null
): void {
  const predicate = (query: { queryKey: readonly unknown[] }) => {
    const [prefix, scopedUserId] = query.queryKey;
    if (typeof prefix !== 'string' || !CUSTOMER_CACHE_PREFIX_SET.has(prefix)) {
      return false;
    }
    if (keepUserId && scopedUserId === keepUserId) {
      return false;
    }
    return true;
  };
  void queryClient.cancelQueries({ predicate });
  queryClient.removeQueries({ predicate });
}
