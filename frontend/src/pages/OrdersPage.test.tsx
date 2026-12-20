// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OrdersPage from './OrdersPage';
import AuthInitializer from '../components/auth/AuthInitializer';
import { useAuthStore } from '../store/authStore';
import * as ordersApi from '../api/orders';
import * as catalogApi from '../api/catalog';
import * as authApi from '../api/auth';

vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));
vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/layout/Footer', () => ({ default: () => null }));

vi.mock('../api/orders', () => ({
  listOrders: vi.fn(),
  listFood: vi.fn(),
}));

vi.mock('../api/catalog', () => ({
  getShowtimes: vi.fn(),
}));

vi.mock('../api/auth', () => ({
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

function renderWithClient(ui: React.ReactElement, queryClient?: QueryClient) {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  return {
    queryClient: client,
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/orders']}>{ui}</MemoryRouter>
      </QueryClientProvider>
    ),
  };
}

const mockOrders: ordersApi.OrderResponse[] = [
  {
    id: 'ord-pending',
    order_code: 'CGPENDING0000001',
    showtime_id: 'st-1',
    subtotal: 210000,
    discount: 0,
    total: 210000,
    payment_status: 'pending',
    order_status: 'pending_payment',
    created_at: '2026-11-22T12:00:00Z', // 19:00 VN
    items: [
      {
        id: 'oi-1',
        item_type: 'food',
        ref_id: 'food-1',
        quantity: 1,
        unit_price: 60000,
        amount: 60000,
      },
    ],
    seat_ids: ['s1', 's2'],
  },
  {
    id: 'ord-confirmed',
    order_code: 'CGCONFIRMED00002',
    showtime_id: 'st-1',
    subtotal: 200000,
    discount: 20000,
    total: 180000,
    payment_status: 'paid',
    order_status: 'confirmed',
    created_at: '2026-11-21T08:15:00Z', // 15:15 VN
    items: [],
    seat_ids: ['s3', 's4'],
  },
  {
    id: 'ord-cancelled',
    order_code: 'CGCANCELLED00003',
    showtime_id: 'st-past',
    subtotal: 90000,
    discount: 0,
    total: 90000,
    payment_status: 'failed',
    order_status: 'cancelled',
    created_at: '2026-11-20T05:00:00Z', // 12:00 VN
    items: [],
    seat_ids: ['s5'],
  },
  {
    id: 'ord-expired',
    order_code: 'CGEXPIRED0000004',
    showtime_id: 'st-past',
    subtotal: 90000,
    discount: 0,
    total: 90000,
    payment_status: 'pending',
    order_status: 'expired',
    created_at: '2026-11-19T03:30:00Z', // 10:30 VN
    items: [],
    seat_ids: ['s6'],
  },
];

describe('OrdersPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    vi.mocked(catalogApi.getShowtimes).mockResolvedValue([
      {
        id: 'st-1',
        movie_id: 'mov-1',
        movie_title: 'Dune: Part Two',
        cinema_id: 'cin-1',
        cinema_name: 'CineGo Landmark 81',
        hall_id: 'hall-1',
        hall_name: 'Hall 1',
        start_at: '2026-11-25T12:00:00Z',
        end_at: '2026-11-25T14:45:00Z',
        language: 'Phụ đề Việt',
        base_price: 90000,
        available_seats: 42,
      },
    ]);
    vi.mocked(ordersApi.listFood).mockResolvedValue([
      {
        id: 'food-1',
        name: 'Combo Bắp Nước Lớn',
        category: 'Combo',
        price: 60000,
        image_url: null,
      },
    ]);
  });

  afterEach(() => {
    useAuthStore.getState().logout();
    cleanup();
  });

  it('renders EmptyState when user has no orders', async () => {
    vi.mocked(ordersApi.listOrders).mockResolvedValueOnce([]);

    renderWithClient(<OrdersPage />);

    expect(await screen.findByText('Chưa có đơn hàng nào')).toBeDefined();
    expect(screen.getByText('Khám phá phim')).toBeDefined();
  });

  it('renders ErrorState and retries when listOrders fails', async () => {
    vi.mocked(ordersApi.listOrders)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce([mockOrders[1]]);

    renderWithClient(<OrdersPage />);

    expect(await screen.findByText('Không thể tải lịch sử đơn hàng')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/ }));

    expect(await screen.findByText('CGCONFIRMED00002')).toBeDefined();
  });

  it('renders orders with status badges, showtime/food enrichment, Vietnam times and detail links', async () => {
    vi.mocked(ordersApi.listOrders).mockResolvedValueOnce(mockOrders);

    renderWithClient(<OrdersPage />);

    expect(await screen.findByText('CGPENDING0000001')).toBeDefined();
    expect(screen.getByText('CGCONFIRMED00002')).toBeDefined();
    expect(screen.getByText('CGCANCELLED00003')).toBeDefined();
    expect(screen.getByText('CGEXPIRED0000004')).toBeDefined();

    // Enriched movie title, hall name, and food name
    expect(screen.getAllByText('Dune: Part Two').length).toBe(2);
    expect(screen.getAllByText(/CineGo Landmark 81 — Phòng 1/).length).toBe(2);
    expect(screen.getByText('1× Combo Bắp Nước Lớn')).toBeDefined();

    // Timestamps in Vietnam timezone
    expect(screen.getByText(/Đặt lúc 22\/11\/2026 19:00/)).toBeDefined();
    expect(screen.getByText(/Đặt lúc 21\/11\/2026 15:15/)).toBeDefined();

    // Payment & order status badges
    expect(screen.getAllByText('Chờ thanh toán').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Đã xác nhận').length).toBeGreaterThan(0);
    expect(screen.getByText('Đã thanh toán')).toBeDefined();
    expect(screen.getByText('Thanh toán thất bại')).toBeDefined();

    // Action links point to /orders/:orderId
    const pendingLink = screen.getByRole('link', { name: /Thanh toán \/ Chi tiết/ });
    expect(pendingLink.getAttribute('href')).toBe('/orders/ord-pending');
    const detailLinks = screen.getAllByRole('link', { name: /Xem chi tiết/ });
    expect(detailLinks[0].getAttribute('href')).toBe('/orders/ord-confirmed');
  });

  it('filters orders by status tabs', async () => {
    vi.mocked(ordersApi.listOrders).mockResolvedValueOnce(mockOrders);

    renderWithClient(<OrdersPage />);
    await screen.findByText('CGPENDING0000001');

    fireEvent.click(screen.getByRole('tab', { name: /Đã xác nhận/ }));
    expect(screen.getByText('CGCONFIRMED00002')).toBeDefined();
    expect(screen.queryByText('CGPENDING0000001')).toBeNull();
    expect(screen.queryByText('CGCANCELLED00003')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /Chờ thanh toán/ }));
    expect(screen.getByText('CGPENDING0000001')).toBeDefined();
    expect(screen.queryByText('CGCONFIRMED00002')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /Tất cả/ }));
    expect(screen.getByText('CGCONFIRMED00002')).toBeDefined();
    expect(screen.getByText('CGEXPIRED0000004')).toBeDefined();
  });

  it('renders cleanly even when optional enrichment endpoints fail', async () => {
    vi.mocked(ordersApi.listOrders).mockResolvedValueOnce([mockOrders[0]]);
    vi.mocked(catalogApi.getShowtimes).mockRejectedValueOnce(new Error('offline'));
    vi.mocked(ordersApi.listFood).mockRejectedValueOnce(new Error('offline'));

    renderWithClient(<OrdersPage />);

    expect(await screen.findByText('CGPENDING0000001')).toBeDefined();
    expect(screen.getByText('Đơn đặt vé xem phim (2 ghế)')).toBeDefined();
    expect(screen.getByText('1 món bắp nước')).toBeDefined();
  });

  it('supports pagination when a full page of 20 orders is returned', async () => {
    const page1 = Array.from({ length: 20 }, (_, i) => ({
      ...mockOrders[1],
      id: `ord-${i + 1}`,
      order_code: `CGPAGE1_${String(i + 1).padStart(4, '0')}`,
    }));
    const page2 = [
      {
        ...mockOrders[1],
        id: 'ord-21',
        order_code: 'CGPAGE2_0021',
      },
    ];

    vi.mocked(ordersApi.listOrders)
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2);

    renderWithClient(<OrdersPage />);

    expect(await screen.findByText('CGPAGE1_0001')).toBeDefined();
    expect(screen.getByText('Trang 1')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Trang sau/ }));

    await waitFor(() => {
      expect(ordersApi.listOrders).toHaveBeenCalledWith(2, 20);
    });
    expect(await screen.findByText('CGPAGE2_0021')).toBeDefined();
    expect(screen.getByText('Trang 2')).toBeDefined();
    expect((screen.getByRole('button', { name: /Trang sau/ }) as HTMLButtonElement).disabled).toBe(
      true
    );
  });

  it('keeps active filter across pagination and displays page-scoped note', async () => {
    const page1 = Array.from({ length: 20 }, (_, i) => ({
      ...mockOrders[1],
      id: `ord-p1-${i + 1}`,
      order_code: `CGP1_${String(i + 1).padStart(4, '0')}`,
      order_status: 'confirmed' as const,
    }));
    const page2 = [
      {
        ...mockOrders[2],
        id: 'ord-p2-cancelled',
        order_code: 'CGP2_CANCELLED',
        order_status: 'cancelled' as const,
      },
    ];

    vi.mocked(ordersApi.listOrders)
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2);

    renderWithClient(<OrdersPage />);
    await screen.findByText('CGP1_0001');

    expect(screen.getByText(/Bộ lọc và số đếm đang áp dụng cho các đơn hàng trên trang 1/)).toBeDefined();

    fireEvent.click(screen.getByRole('tab', { name: /Đã hủy/ }));
    expect(screen.getByText(/Không có đơn hàng nào ở trạng thái này trên trang 1/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra trang sau/ }));

    expect(await screen.findByText('CGP2_CANCELLED')).toBeDefined();
    expect(screen.getByRole('tab', { name: /Đã hủy/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('retains unmatched out-of-stock food count alongside resolved food names', async () => {
    const mixedFoodOrder: ordersApi.OrderResponse = {
      ...mockOrders[0],
      id: 'ord-mixed-food',
      order_code: 'CGMIXEDFOOD00001',
      items: [
        {
          id: 'oi-active',
          item_type: 'food',
          ref_id: 'food-1',
          quantity: 1,
          unit_price: 60000,
          amount: 60000,
        },
        {
          id: 'oi-archived',
          item_type: 'food',
          ref_id: 'food-inactive',
          quantity: 2,
          unit_price: 35000,
          amount: 70000,
        },
      ],
    };
    vi.mocked(ordersApi.listOrders).mockResolvedValueOnce([mixedFoodOrder]);

    renderWithClient(<OrdersPage />);

    expect(await screen.findByText('CGMIXEDFOOD00001')).toBeDefined();
    expect(screen.getByText('1× Combo Bắp Nước Lớn + 2 món khác')).toBeDefined();
  });

  it('prefers item.item_name when catalog food lookup misses, preserving count fallback only when neither name exists', async () => {
    const orderWithItemNames: ordersApi.OrderResponse = {
      ...mockOrders[0],
      id: 'ord-item-name',
      order_code: 'CGITEMNAME000001',
      items: [
        {
          id: 'oi-archived-named',
          item_type: 'food',
          ref_id: 'food-archived-1',
          item_name: 'Bắp Caramel Ngừng Bán',
          quantity: 2,
          unit_price: 55000,
          amount: 110000,
        },
        {
          id: 'oi-unnamed',
          item_type: 'food',
          ref_id: 'food-unknown',
          item_name: null,
          quantity: 1,
          unit_price: 30000,
          amount: 30000,
        },
      ],
    };
    vi.mocked(ordersApi.listOrders).mockResolvedValueOnce([orderWithItemNames]);
    vi.mocked(ordersApi.listFood).mockResolvedValueOnce([]);

    renderWithClient(<OrdersPage />);

    expect(await screen.findByText('CGITEMNAME000001')).toBeDefined();
    expect(screen.getByText('2× Bắp Caramel Ngừng Bán + 1 món khác')).toBeDefined();
  });

  it('falls back to order movie_title, cinema_name, hall_name, and showtime_start_at when catalog has no matching showtime', async () => {
    const pastOrderWithMeta: ordersApi.OrderResponse = {
      ...mockOrders[2],
      id: 'ord-past-meta',
      order_code: 'CGPASTMETA000001',
      showtime_id: 'st-past-unlisted',
      movie_title: 'Oppenheimer',
      cinema_name: 'CineGo Quận 1',
      hall_name: 'Hall 4',
      showtime_start_at: '2026-10-15T12:30:00Z', // 19:30 VN, Thứ 5, 15/10/2026
    };
    vi.mocked(ordersApi.listOrders).mockResolvedValueOnce([pastOrderWithMeta]);
    vi.mocked(catalogApi.getShowtimes).mockResolvedValueOnce([]);

    renderWithClient(<OrdersPage />);

    expect(await screen.findByText('CGPASTMETA000001')).toBeDefined();
    expect(screen.getByText('Oppenheimer')).toBeDefined();
    expect(screen.getByText(/CineGo Quận 1 — Phòng 4/)).toBeDefined();
    expect(screen.getByText('19:30')).toBeDefined();
    expect(screen.getByText(/15\/10\/2026/)).toBeDefined();
  });

  it('isolates cached order history when switching accounts in the same browser', async () => {
    const sharedClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: 60_000, gcTime: 60_000 },
      },
    });
    const userBOrder: ordersApi.OrderResponse = {
      ...mockOrders[1],
      id: 'ord-user-b',
      order_code: 'CGUSERB_ONLY0001',
    };

    vi.mocked(ordersApi.listOrders)
      .mockResolvedValueOnce([mockOrders[0]])
      .mockResolvedValueOnce([userBOrder]);

    const { rerender } = renderWithClient(
      <AuthInitializer>
        <OrdersPage />
      </AuthInitializer>,
      sharedClient
    );

    expect(await screen.findByText('CGPENDING0000001')).toBeDefined();

    // Switch account in the same browser session
    useAuthStore.getState().login({
      access_token: 'token-b',
      token_type: 'bearer',
      expires_in: 1800,
      user: userB,
    });

    rerender(
      <QueryClientProvider client={sharedClient}>
        <MemoryRouter initialEntries={['/orders']}>
          <AuthInitializer>
            <OrdersPage />
          </AuthInitializer>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('CGUSERB_ONLY0001')).toBeDefined();
    expect(screen.queryByText('CGPENDING0000001')).toBeNull();
  });
});
