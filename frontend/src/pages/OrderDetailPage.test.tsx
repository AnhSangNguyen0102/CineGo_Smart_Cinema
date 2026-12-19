// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OrderDetailPage from './OrderDetailPage';
import * as ordersApi from '../api/orders';
import * as bookingApi from '../api/booking';
import * as catalogApi from '../api/catalog';

vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));
vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/layout/Footer', () => ({ default: () => null }));

vi.mock('../api/orders', () => ({
  getOrder: vi.fn(),
  listFood: vi.fn(),
  cancelOrder: vi.fn(),
  payOrder: vi.fn(),
}));

vi.mock('../api/booking', () => ({
  getSeatMap: vi.fn(),
}));

vi.mock('../api/catalog', () => ({
  getShowtimes: vi.fn(),
}));

function renderOrderDetail(orderId = 'ord-1') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/orders/${orderId}`]}>
        <Routes>
          <Route path="/orders/:orderId" element={<OrderDetailPage />} />
          <Route path="/tickets" element={<div>Tickets Destination</div>} />
          <Route path="/orders" element={<div>Orders List Destination</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const confirmedOrder: ordersApi.OrderResponse = {
  id: 'ord-1',
  order_code: 'CGCONFIRMED12345',
  showtime_id: 'st-1',
  subtotal: 260000,
  discount: 20000,
  total: 240000,
  payment_status: 'paid',
  order_status: 'confirmed',
  created_at: '2026-11-22T12:00:00Z',
  items: [
    {
      id: 'item-1',
      item_type: 'food',
      ref_id: 'food-1',
      quantity: 1,
      unit_price: 70000,
      amount: 70000,
    },
  ],
  seat_ids: ['seat-1', 'seat-2'],
};

const pendingOrder: ordersApi.OrderResponse = {
  ...confirmedOrder,
  id: 'ord-pending',
  order_code: 'CGPENDING9999999',
  payment_status: 'pending',
  order_status: 'pending_payment',
};

describe('OrderDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(bookingApi.getSeatMap).mockResolvedValue({
      showtime_id: 'st-1',
      hold_expires_in_minutes: 5,
      seats: [
        { id: 'seat-1', row_label: 'D', seat_number: 5, seat_type: 'vip', price: 95000, status: 'sold' },
        { id: 'seat-2', row_label: 'D', seat_number: 6, seat_type: 'vip', price: 95000, status: 'sold' },
      ],
    });
    vi.mocked(catalogApi.getShowtimes).mockResolvedValue([
      {
        id: 'st-1',
        movie_id: 'mov-1',
        movie_title: 'Interstellar',
        cinema_id: 'cin-1',
        cinema_name: 'CineGo Landmark 81',
        hall_id: 'hall-1',
        hall_name: 'Hall 2',
        start_at: '2026-11-25T12:00:00Z',
        end_at: '2026-11-25T14:50:00Z',
        language: 'IMAX 2D',
        base_price: 95000,
        available_seats: 12,
      },
    ]);
    vi.mocked(ordersApi.listFood).mockResolvedValue([
      {
        id: 'food-1',
        name: 'Combo Bắp Phô Mai',
        category: 'Combo',
        price: 70000,
        image_url: null,
      },
    ]);
  });

  afterEach(() => {
    cleanup();
  });

  it('loads order via GET /orders/:orderId and renders enriched seats, concessions, pricing, and tickets CTA', async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValueOnce(confirmedOrder);

    renderOrderDetail('ord-1');

    expect(await screen.findByText('CGCONFIRMED12345')).toBeDefined();
    expect(ordersApi.getOrder).toHaveBeenCalledWith('ord-1');

    // Enriched showtime & seats
    expect(await screen.findByText('Interstellar')).toBeDefined();
    expect(screen.getByText(/CineGo Landmark 81 — Phòng 2/)).toBeDefined();
    expect(await screen.findByText('D5')).toBeDefined();
    expect(screen.getByText('D6')).toBeDefined();

    // Enriched food
    expect(await screen.findByText('Combo Bắp Phô Mai')).toBeDefined();

    // Badges and CTA to tickets
    expect(screen.getByText('Đã xác nhận')).toBeDefined();
    expect(screen.getByText('Đã thanh toán')).toBeDefined();
    const ticketsLink = screen.getByRole('link', { name: /Xem vé QR của tôi/ });
    expect(ticketsLink.getAttribute('href')).toBe('/tickets');
  });

  it('shows 404 not-found message when order does not exist', async () => {
    vi.mocked(ordersApi.getOrder).mockRejectedValueOnce({
      response: { status: 404, data: { detail: 'Order not found' } },
    });

    renderOrderDetail('missing-id');

    expect(await screen.findByText('Không tìm thấy đơn hàng')).toBeDefined();
    expect(screen.getByRole('link', { name: /Về danh sách đơn hàng/ }).getAttribute('href')).toBe(
      '/orders'
    );
  });

  it('allows paying a pending order and navigates to /tickets on success', async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValue(pendingOrder);
    vi.mocked(ordersApi.payOrder).mockResolvedValueOnce({
      payment_id: 'pay-1',
      order_id: 'ord-pending',
      status: 'succeeded',
      amount: 240000,
      ticket_codes: ['TK_A', 'TK_B'],
      qr_tokens: ['qr-a', 'qr-b'],
    });

    renderOrderDetail('ord-pending');

    await screen.findByText('CGPENDING9999999');

    // Pick VNPAY (mock_card)
    fireEvent.click(screen.getByRole('radio', { name: /VNPAY/ }));
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/ }));

    await waitFor(() => {
      expect(ordersApi.payOrder).toHaveBeenCalledWith(
        'ord-pending',
        expect.objectContaining({
          payment_method: 'mock_card',
          simulated_result: 'succeeded',
        })
      );
    });

    expect(await screen.findByText('Tickets Destination')).toBeDefined();
  });

  it('preserves idempotency key on network error and shows friendly message on 409 expired seat hold', async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValue(pendingOrder);
    vi.mocked(ordersApi.payOrder)
      .mockRejectedValueOnce(new Error('Network down'))
      .mockRejectedValueOnce({
        response: { status: 409, data: { detail: 'Seat hold expired; cancel the order and select seats again' } },
      });

    renderOrderDetail('ord-pending');
    await screen.findByText('CGPENDING9999999');

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/ }));
    expect(await screen.findByText(/Lỗi kết nối mạng khi thanh toán/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/ }));
    expect(await screen.findByText(/Thời gian giữ ghế đã hết hạn/)).toBeDefined();

    const firstKey = vi.mocked(ordersApi.payOrder).mock.calls[0][1].idempotency_key;
    const secondKey = vi.mocked(ordersApi.payOrder).mock.calls[1][1].idempotency_key;
    expect(secondKey).toBe(firstKey);
  });

  it('cancels a pending order after two-step confirmation and refreshes to cancelled status', async () => {
    vi.mocked(ordersApi.getOrder)
      .mockResolvedValueOnce(pendingOrder)
      .mockResolvedValueOnce({ ...pendingOrder, order_status: 'cancelled' });
    vi.mocked(ordersApi.cancelOrder).mockResolvedValueOnce(undefined);

    renderOrderDetail('ord-pending');
    await screen.findByText('CGPENDING9999999');

    fireEvent.click(screen.getByRole('button', { name: /Hủy đơn hàng/ }));
    expect(screen.getByText(/Bạn chắc chắn muốn hủy đơn này/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận hủy/ }));

    await waitFor(() => {
      expect(ordersApi.cancelOrder).toHaveBeenCalledWith('ord-pending');
    });

    expect(
      await screen.findByText('Đơn hàng đã được hủy và các ghế đang giữ đã được giải phóng.')
    ).toBeDefined();
    expect(await screen.findByText('Đã hủy')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Thanh toán ngay/ })).toBeNull();
  });
});
