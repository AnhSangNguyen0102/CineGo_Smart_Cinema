// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OrdersPage from './OrdersPage';
import * as ordersApi from '../api/orders';
import * as catalogApi from '../api/catalog';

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

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/orders']}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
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
    vi.clearAllMocks();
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
});
