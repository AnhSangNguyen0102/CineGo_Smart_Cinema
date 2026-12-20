// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OrderDetailPage from './OrderDetailPage';
import AuthInitializer from '../components/auth/AuthInitializer';
import { useAuthStore } from '../store/authStore';
import { useBookingStore } from '../store/bookingStore';
import * as ordersApi from '../api/orders';
import * as bookingApi from '../api/booking';
import * as catalogApi from '../api/catalog';
import * as authApi from '../api/auth';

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

const TicketsDestinationSpy: React.FC = () => {
  const loc = useLocation();
  const state = loc.state as { ticketCodes?: string[]; newTicketCodes?: string[] } | null;
  return (
    <div>
      <div>Tickets Destination</div>
      <div data-testid="tickets-dest-url">{loc.pathname + loc.search}</div>
      <div data-testid="tickets-dest-state">{JSON.stringify(state)}</div>
    </div>
  );
};

function renderOrderDetail(orderId = 'ord-1', queryClient?: QueryClient, withAuthInit = false) {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  const content = (
    <MemoryRouter initialEntries={[`/orders/${orderId}`]}>
      <Routes>
        <Route path="/orders/:orderId" element={<OrderDetailPage />} />
        <Route path="/tickets" element={<TicketsDestinationSpy />} />
        <Route path="/orders" element={<div>Orders List Destination</div>} />
      </Routes>
    </MemoryRouter>
  );
  return {
    queryClient: client,
    ...render(
      <QueryClientProvider client={client}>
        {withAuthInit ? <AuthInitializer>{content}</AuthInitializer> : content}
      </QueryClientProvider>
    ),
  };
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
    vi.resetAllMocks();
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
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
    useAuthStore.getState().logout();
    useBookingStore.getState().reset();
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
    expect(screen.getByTestId('tickets-dest-url').textContent).toBe('/tickets');
    expect(JSON.parse(screen.getByTestId('tickets-dest-state').textContent || 'null')).toEqual({
      newTicketCodes: ['TK_A', 'TK_B'],
      ownerUserId: 'user-a',
    });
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

  it('preserves idempotency key on 5xx errors and rotates key + refreshes status when payment fails', async () => {
    vi.mocked(ordersApi.getOrder)
      .mockResolvedValueOnce(pendingOrder)
      .mockResolvedValueOnce(pendingOrder)
      .mockResolvedValueOnce({ ...pendingOrder, payment_status: 'failed' });
    vi.mocked(ordersApi.payOrder)
      .mockRejectedValueOnce({ response: { status: 503, data: { detail: 'Service unavailable' } } })
      .mockResolvedValueOnce({
        payment_id: 'pay-failed',
        order_id: 'ord-pending',
        status: 'failed',
        amount: 240000,
        ticket_codes: [],
        qr_tokens: [],
      })
      .mockResolvedValueOnce({
        payment_id: 'pay-ok',
        order_id: 'ord-pending',
        status: 'succeeded',
        amount: 240000,
        ticket_codes: ['TK_1'],
        qr_tokens: ['qr-1'],
      });

    renderOrderDetail('ord-pending');
    await screen.findByText('CGPENDING9999999');

    // 1st attempt: 503 should keep idempotency key
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/ }));
    expect(await screen.findByText(/Máy chủ gặp sự cố khi xử lý thanh toán/)).toBeDefined();

    // 2nd attempt: returns failed payment -> updates status badge and rotates key
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/ }));
    expect(await screen.findByText(/Giao dịch không thành công/)).toBeDefined();
    expect(await screen.findByText('Thanh toán thất bại')).toBeDefined();

    // 3rd attempt: succeeds with a fresh rotated key
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/ }));
    expect(await screen.findByText('Tickets Destination')).toBeDefined();

    const [firstCall, secondCall, thirdCall] = vi.mocked(ordersApi.payOrder).mock.calls;
    expect(secondCall[1].idempotency_key).toBe(firstCall[1].idempotency_key);
    expect(thirdCall[1].idempotency_key).not.toBe(secondCall[1].idempotency_key);
  });

  it('prevents concurrent duplicate payment requests on rapid double-click', async () => {
    let resolvePayment!: (value: ordersApi.PaymentResponse) => void;
    vi.mocked(ordersApi.getOrder).mockResolvedValue(pendingOrder);
    vi.mocked(ordersApi.payOrder).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePayment = resolve;
        })
    );

    renderOrderDetail('ord-pending');
    await screen.findByText('CGPENDING9999999');

    const payButton = screen.getByRole('button', { name: /Thanh toán ngay/ });
    fireEvent.click(payButton);
    fireEvent.click(payButton);

    expect(ordersApi.payOrder).toHaveBeenCalledTimes(1);

    resolvePayment({
      payment_id: 'pay-once',
      order_id: 'ord-pending',
      status: 'succeeded',
      amount: 240000,
      ticket_codes: ['TK_ONCE'],
      qr_tokens: ['qr-once'],
    });
    expect(await screen.findByText('Tickets Destination')).toBeDefined();
    expect(screen.getByTestId('tickets-dest-url').textContent).toBe('/tickets');
    expect(JSON.parse(screen.getByTestId('tickets-dest-state').textContent || 'null')).toEqual({
      newTicketCodes: ['TK_ONCE'],
      ownerUserId: 'user-a',
    });
  });

  it('renders refunded state and shows unresolved seat count when seat map is incomplete', async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValueOnce({
      ...confirmedOrder,
      order_status: 'cancelled',
      payment_status: 'refunded',
    });
    vi.mocked(bookingApi.getSeatMap).mockResolvedValueOnce({
      showtime_id: 'st-1',
      hold_expires_in_minutes: 5,
      seats: [
        { id: 'seat-1', row_label: 'D', seat_number: 5, seat_type: 'vip', price: 95000, status: 'sold' },
      ],
    });

    renderOrderDetail('ord-1');

    expect(await screen.findByText('D5')).toBeDefined();
    expect(screen.getByText('+1 ghế khác')).toBeDefined();
    expect(screen.getByText(/Đơn hàng này đã được hoàn tiền/)).toBeDefined();
    expect(screen.queryByRole('link', { name: /Xem vé QR của tôi/ })).toBeNull();
  });

  it('does not expose previous customer cached order detail after account switch', async () => {
    const sharedClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: 60_000, gcTime: 60_000 },
      },
    });

    vi.mocked(ordersApi.getOrder)
      .mockResolvedValueOnce(confirmedOrder)
      .mockRejectedValueOnce({
        response: { status: 404, data: { detail: 'Order not found' } },
      });

    const { unmount } = renderOrderDetail('ord-1', sharedClient, true);
    expect(await screen.findByText('CGCONFIRMED12345')).toBeDefined();
    unmount();

    // Another customer logs in within the same browser and opens the same order URL
    useAuthStore.getState().login({
      access_token: 'token-b',
      token_type: 'bearer',
      expires_in: 1800,
      user: userB,
    });
    vi.mocked(authApi.me).mockResolvedValue(userB);

    renderOrderDetail('ord-1', sharedClient, true);

    expect(await screen.findByText('Không tìm thấy đơn hàng')).toBeDefined();
    expect(screen.queryByText('CGCONFIRMED12345')).toBeNull();
  });

  it('resets bookingStore on pay/cancel only when booking orderId matches, preserving a newer booking for the same showtime', async () => {
    const showtimeMeta = {
      id: 'st-1',
      movieTitle: 'Interstellar',
      cinemaName: 'CineGo Landmark 81',
      hallName: 'Hall 2',
      startAt: '2026-11-25T12:00:00Z',
    };
    const newerSeats = [{ id: 'seat-99', label: 'E1', price: 95000, seat_type: 'standard' }];

    // 1. Newer reservation for the SAME showtime (no orderId yet) must be preserved when paying an older pending order
    useBookingStore.getState().setShowtime(showtimeMeta);
    useBookingStore.getState().setSelectedSeats(newerSeats);
    useBookingStore.getState().setHolds(['hold-new-1'], '2026-11-25T11:55:00Z');

    vi.mocked(ordersApi.getOrder).mockResolvedValue(pendingOrder);
    vi.mocked(ordersApi.payOrder).mockResolvedValueOnce({
      payment_id: 'pay-older',
      order_id: 'ord-pending',
      status: 'succeeded',
      amount: 240000,
      ticket_codes: ['TK_OLD'],
      qr_tokens: ['qr-old'],
    });

    const { unmount } = renderOrderDetail('ord-pending');
    await screen.findByText('CGPENDING9999999');
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/ }));
    expect(await screen.findByText('Tickets Destination')).toBeDefined();

    expect(useBookingStore.getState().showtime?.id).toBe('st-1');
    expect(useBookingStore.getState().holdIds).toEqual(['hold-new-1']);
    expect(useBookingStore.getState().selectedSeats).toEqual(newerSeats);
    unmount();

    // 2. Booking belonging to a DIFFERENT order for the same showtime is also preserved on cancel
    useBookingStore.getState().setOrderId('ord-other');
    vi.mocked(ordersApi.getOrder)
      .mockResolvedValueOnce(pendingOrder)
      .mockResolvedValueOnce({ ...pendingOrder, order_status: 'cancelled' });
    vi.mocked(ordersApi.cancelOrder).mockResolvedValueOnce(undefined);

    const second = renderOrderDetail('ord-pending');
    await screen.findByText('CGPENDING9999999');
    fireEvent.click(screen.getByRole('button', { name: /Hủy đơn hàng/ }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận hủy/ }));
    expect(await screen.findByText('Đã hủy')).toBeDefined();
    expect(useBookingStore.getState().orderId).toBe('ord-other');
    expect(useBookingStore.getState().holdIds).toEqual(['hold-new-1']);
    second.unmount();

    // 3. Booking whose orderId MATCHES the cancelled order IS reset
    useBookingStore.getState().setOrderId('ord-pending');
    vi.mocked(ordersApi.getOrder)
      .mockResolvedValueOnce(pendingOrder)
      .mockResolvedValueOnce({ ...pendingOrder, order_status: 'cancelled' });
    vi.mocked(ordersApi.cancelOrder).mockResolvedValueOnce(undefined);

    renderOrderDetail('ord-pending');
    await screen.findByText('CGPENDING9999999');
    fireEvent.click(screen.getByRole('button', { name: /Hủy đơn hàng/ }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận hủy/ }));
    expect(await screen.findByText('Đã hủy')).toBeDefined();
    expect(useBookingStore.getState().showtime).toBeNull();
    expect(useBookingStore.getState().holdIds).toEqual([]);
    expect(useBookingStore.getState().orderId).toBeNull();
  });

  it('invalidates the seat-map query for targetShowtimeId after cancellation succeeds', async () => {
    const sharedClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 60_000 } },
    });
    const invalidateSpy = vi.spyOn(sharedClient, 'invalidateQueries');

    vi.mocked(ordersApi.getOrder)
      .mockResolvedValueOnce(pendingOrder)
      .mockResolvedValueOnce({ ...pendingOrder, order_status: 'cancelled' });
    vi.mocked(ordersApi.cancelOrder).mockResolvedValueOnce(undefined);

    renderOrderDetail('ord-pending', sharedClient);
    await screen.findByText('CGPENDING9999999');

    fireEvent.click(screen.getByRole('button', { name: /Hủy đơn hàng/ }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận hủy/ }));

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['seat-map', 'st-1'] });
    });
  });

  it('hands off issued ticket_codes to /tickets via router state without placing codes in the URL', async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValueOnce({
      ...confirmedOrder,
      ticket_codes: ['TK_OLD_1', 'TK_OLD_2'],
    });

    renderOrderDetail('ord-1');
    await screen.findByText('CGCONFIRMED12345');

    const ticketsLink = screen.getByRole('link', { name: /Xem vé QR của tôi/ });
    expect(ticketsLink.getAttribute('href')).toBe('/tickets');

    fireEvent.click(ticketsLink);
    expect(await screen.findByText('Tickets Destination')).toBeDefined();
    expect(screen.getByTestId('tickets-dest-url').textContent).toBe('/tickets');
    expect(JSON.parse(screen.getByTestId('tickets-dest-state').textContent || 'null')).toEqual({
      ticketCodes: ['TK_OLD_1', 'TK_OLD_2'],
      ownerUserId: 'user-a',
    });
  });

  it('prefers item.item_name when food lookup misses and falls back to generic label only when neither exists', async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValueOnce({
      ...confirmedOrder,
      items: [
        {
          id: 'item-archived',
          item_type: 'food',
          ref_id: 'food-archived',
          item_name: 'Combo Bắp Phô Mai Cũ',
          quantity: 1,
          unit_price: 70000,
          amount: 70000,
        },
        {
          id: 'item-unnamed',
          item_type: 'food',
          ref_id: 'food-missing',
          item_name: null,
          quantity: 1,
          unit_price: 30000,
          amount: 30000,
        },
      ],
    });
    vi.mocked(ordersApi.listFood).mockResolvedValueOnce([]);

    renderOrderDetail('ord-1');
    expect(await screen.findByText('Combo Bắp Phô Mai Cũ')).toBeDefined();
    expect(screen.getByText('Món bắp nước #2')).toBeDefined();
  });

  it('omits live seat-map price from seat chips while retaining the stored aggregate seat total', async () => {
    // Order subtotal is 260,000 - 70,000 food = 190,000 stored aggregate seats total,
    // whereas live seat map has been repriced to 145,000 per seat (290,000 total).
    vi.mocked(ordersApi.getOrder).mockResolvedValueOnce(confirmedOrder);
    vi.mocked(bookingApi.getSeatMap).mockResolvedValueOnce({
      showtime_id: 'st-1',
      hold_expires_in_minutes: 5,
      seats: [
        { id: 'seat-1', row_label: 'D', seat_number: 5, seat_type: 'vip', price: 145000, status: 'sold' },
        { id: 'seat-2', row_label: 'D', seat_number: 6, seat_type: 'vip', price: 145000, status: 'sold' },
      ],
    });

    renderOrderDetail('ord-1');
    expect(await screen.findByText('D5')).toBeDefined();
    expect(screen.getByText('D6')).toBeDefined();
    expect(screen.getAllByText(/190\.000/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/145\.000/)).toBeNull();
  });

  it('falls back to order movie_title, cinema_name, hall_name, and showtime_start_at when catalog has no matching showtime', async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValueOnce({
      ...confirmedOrder,
      showtime_id: 'st-past-1',
      movie_title: 'Past Screening Movie',
      cinema_name: 'CineGo Thảo Điền',
      hall_name: 'Hall 5',
      showtime_start_at: '2026-10-10T11:15:00Z', // 18:15 VN
    });
    vi.mocked(catalogApi.getShowtimes).mockResolvedValueOnce([]);

    renderOrderDetail('ord-1');
    expect(await screen.findByText('Past Screening Movie')).toBeDefined();
    expect(screen.getByText(/CineGo Thảo Điền — Phòng 5/)).toBeDefined();
    expect(screen.getByText('18:15')).toBeDefined();
    expect(screen.getByText(/10\/10\/2026/)).toBeDefined();
  });
});
