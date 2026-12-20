// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CheckoutPage from './CheckoutPage';
import { useAuthStore } from '../store/authStore';
import { useBookingStore } from '../store/bookingStore';
import * as ordersApi from '../api/orders';

vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));
vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/layout/Footer', () => ({ default: () => null }));

vi.mock('../api/orders', () => ({
  listFood: vi.fn(),
  createOrder: vi.fn(),
  cancelOrder: vi.fn(),
  payOrder: vi.fn(),
  previewVoucher: vi.fn(),
}));

const mockShowtime = {
  id: 'showtime-101',
  movieTitle: 'Inception',
  cinemaName: 'CineGo Landmark 81',
  hallName: 'Hall 1',
  startAt: '2026-11-25T19:00:00Z',
  basePrice: 85000,
};

const mockSeats = [
  { id: 'seat-1', label: 'D5', price: 105000, seat_type: 'vip' },
  { id: 'seat-2', label: 'D6', price: 105000, seat_type: 'vip' },
];

const mockFood = [
  { id: 'food-1', name: 'Bắp rang bơ M', category: 'Bắp', price: 45000, image_url: null },
  { id: 'food-2', name: 'Coca-Cola L', category: 'Nước', price: 35000, image_url: null },
];

const pendingOrder = {
  id: 'order-123',
  order_code: 'CG12345678',
  showtime_id: mockShowtime.id,
  subtotal: 210000,
  discount: 0,
  total: 210000,
  payment_status: 'pending',
  order_status: 'pending_payment',
  created_at: new Date().toISOString(),
  items: [],
  seat_ids: ['seat-1', 'seat-2'],
};

const confirmButton = () => screen.getByRole('button', { name: /Xác nhận thanh toán/i }) as HTMLButtonElement;

describe('CheckoutPage', () => {
  let queryClient: QueryClient;

  const seedBooking = (expiresInMs = 5 * 60 * 1000) => {
    useBookingStore.getState().setShowtime(mockShowtime);
    useBookingStore.getState().setSelectedSeats(mockSeats);
    useBookingStore.getState().setHolds(['hold-1', 'hold-2'], new Date(Date.now() + expiresInMs).toISOString());
  };

  const renderPage = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/checkout']}>
          <Routes>
            <Route path="/" element={<div>Home Page</div>} />
            <Route path="/tickets" element={<div>My Tickets Page</div>} />
            <Route path="/orders/:orderId" element={<div>Order Detail Page</div>} />
            <Route path="/showtimes/:showtimeId/seats" element={<div>Seat Map Page</div>} />
            <Route path="/checkout" element={<CheckoutPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    useAuthStore.getState().logout();
    useBookingStore.getState().reset();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    useAuthStore.getState().logout();
    window.localStorage.clear();
    cleanup();
  });

  it('redirects to home if holdIds is empty after hydration', () => {
    renderPage();
    expect(screen.getByText('Home Page')).toBeDefined();
  });

  it('renders the order summary, countdown and food when a hold exists', async () => {
    (ordersApi.listFood as any).mockResolvedValue(mockFood);
    seedBooking();
    renderPage();

    expect(screen.getByText('Inception')).toBeDefined();
    expect(screen.getByText(/D5, D6 \(VIP\)/)).toBeDefined();
    expect(screen.getByText(/Thời gian giữ ghế còn:/)).toBeDefined();
    expect(confirmButton().textContent).toContain('210.000');

    await waitFor(() => {
      expect(screen.getByText('Bắp rang bơ M')).toBeDefined();
      expect(screen.getByText('Coca-Cola L')).toBeDefined();
    });
  });

  it('filters food by category tab and adds chosen food to the total', async () => {
    (ordersApi.listFood as any).mockResolvedValue(mockFood);
    seedBooking();
    renderPage();

    await waitFor(() => expect(screen.getByRole('tab', { name: 'Nước uống' })).toBeDefined());
    fireEvent.click(screen.getByRole('tab', { name: 'Nước uống' }));
    expect(screen.queryByText('Bắp rang bơ M')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm Coca-Cola L' }));
    expect(confirmButton().textContent).toContain('245.000');
  });

  it('keeps the checkout button enabled while food is loading', () => {
    (ordersApi.listFood as any).mockImplementation(() => new Promise(() => {}));
    seedBooking();
    renderPage();

    expect(confirmButton().disabled).toBe(false);
    expect(screen.queryByTestId('confirm-disabled-reason')).toBeNull();
  });

  it('disables checkout with an explanation when the hold has expired, without redirecting', () => {
    (ordersApi.listFood as any).mockResolvedValue([]);
    seedBooking(-10000);
    renderPage();

    expect(confirmButton().disabled).toBe(true);
    expect(screen.getByTestId('confirm-disabled-reason').textContent).toContain(
      'Thời gian giữ ghế đã hết hạn. Vui lòng quay lại chọn ghế.'
    );
  });

  it('shows ErrorState when GET /food fails and retries without disabling checkout', async () => {
    (ordersApi.listFood as any).mockRejectedValue(new Error('Network error'));
    seedBooking();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Không thể tải danh sách bắp nước')).toBeDefined();
    });
    expect(confirmButton().disabled).toBe(false);

    (ordersApi.listFood as any).mockResolvedValue([mockFood[0]]);
    fireEvent.click(screen.getByRole('button', { name: /Tải lại bắp nước/i }));
    await waitFor(() => expect(screen.getByText('Bắp rang bơ M')).toBeDefined());
  });

  it('shows "Hiện chưa có bắp nước" when GET /food returns an empty list', async () => {
    (ordersApi.listFood as any).mockResolvedValue([]);
    seedBooking();
    renderPage();

    await waitFor(() => expect(screen.getByText('Hiện chưa có bắp nước')).toBeDefined());
  });

  it('shows an error when the voucher cannot be applied', async () => {
    (ordersApi.listFood as any).mockResolvedValue([]);
    (ordersApi.previewVoucher as any).mockRejectedValue({ response: { status: 422 } });
    seedBooking();
    renderPage();

    fireEvent.change(screen.getByLabelText('Mã giảm giá'), { target: { value: 'expired' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));

    await waitFor(() => {
      expect(screen.getByText(/Mã giảm giá không hợp lệ hoặc không đủ điều kiện áp dụng/i)).toBeDefined();
    });
    expect(ordersApi.previewVoucher).toHaveBeenCalledWith('EXPIRED', 210000);
    expect(confirmButton().textContent).toContain('210.000');
  });

  it('applies a voucher, shows the discount and sends the code with the order', async () => {
    (ordersApi.listFood as any).mockResolvedValue([]);
    (ordersApi.previewVoucher as any).mockResolvedValue({ code: 'CINEGO10', voucher_type: 'percent', discount: 21000 });
    (ordersApi.createOrder as any).mockResolvedValue({ ...pendingOrder, discount: 21000, total: 189000 });
    (ordersApi.payOrder as any).mockResolvedValue({
      payment_id: 'pay-1',
      order_id: 'order-123',
      status: 'succeeded',
      amount: 189000,
      ticket_codes: ['TK1'],
      qr_tokens: ['qr1'],
    });
    seedBooking();
    renderPage();

    fireEvent.change(screen.getByLabelText('Mã giảm giá'), { target: { value: 'cinego10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));

    await waitFor(() => expect(screen.getByText(/Đã áp dụng mã CINEGO10/)).toBeDefined());
    expect(confirmButton().textContent).toContain('189.000');

    fireEvent.click(confirmButton());
    await waitFor(() => expect(screen.getByText('My Tickets Page')).toBeDefined());
    expect((ordersApi.createOrder as any).mock.calls[0][0].voucher_code).toBe('CINEGO10');
  });

  it('creates the order and pays it with the chosen method in one click', async () => {
    (ordersApi.listFood as any).mockResolvedValue([]);
    (ordersApi.createOrder as any).mockResolvedValue(pendingOrder);
    (ordersApi.payOrder as any).mockResolvedValue({
      payment_id: 'pay-123',
      order_id: 'order-123',
      status: 'succeeded',
      amount: 210000,
      ticket_codes: ['TK123', 'TK124'],
      qr_tokens: ['qr1', 'qr2'],
    });
    seedBooking();
    renderPage();

    fireEvent.click(screen.getByRole('radio', { name: /VNPAY/ }));
    fireEvent.click(confirmButton());

    await waitFor(() => expect(screen.getByText('My Tickets Page')).toBeDefined());
    expect((ordersApi.payOrder as any).mock.calls[0][0]).toBe('order-123');
    expect((ordersApi.payOrder as any).mock.calls[0][1].payment_method).toBe('mock_card');
    expect(useBookingStore.getState().holdIds).toEqual([]);
    expect(useBookingStore.getState().showtime).toBeNull();
  });

  it('after a failed payment, locks the order and retries payment without creating another order', async () => {
    (ordersApi.listFood as any).mockResolvedValue(mockFood);
    (ordersApi.createOrder as any).mockResolvedValue(pendingOrder);
    (ordersApi.payOrder as any).mockResolvedValueOnce({
      payment_id: 'pay-1',
      order_id: 'order-123',
      status: 'failed',
      amount: 210000,
      ticket_codes: [],
      qr_tokens: [],
    });
    seedBooking();
    renderPage();

    await waitFor(() => expect(screen.getByText('Bắp rang bơ M')).toBeDefined());
    fireEvent.click(confirmButton());

    await waitFor(() => {
      expect(screen.getByText(/CG12345678/)).toBeDefined();
      expect(screen.getByText(/mô phỏng thất bại/)).toBeDefined();
    });
    expect(useBookingStore.getState().orderId).toBe('order-123');
    expect((screen.getByRole('button', { name: 'Thêm Bắp rang bơ M' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('Mã giảm giá') as HTMLInputElement).disabled).toBe(true);

    (ordersApi.payOrder as any).mockResolvedValueOnce({
      payment_id: 'pay-2',
      order_id: 'order-123',
      status: 'succeeded',
      amount: 210000,
      ticket_codes: ['TK1'],
      qr_tokens: ['qr1'],
    });
    fireEvent.click(confirmButton());

    await waitFor(() => expect(screen.getByText('My Tickets Page')).toBeDefined());
    expect(ordersApi.createOrder).toHaveBeenCalledTimes(1);
    expect(ordersApi.payOrder).toHaveBeenCalledTimes(2);
  });

  it('cancelling releases the holds and returns to the seat map of the same showtime', async () => {
    (ordersApi.listFood as any).mockResolvedValue([]);
    const bookingApi = await import('../api/booking');
    const release = vi.spyOn(bookingApi, 'releaseHold').mockResolvedValue(undefined as any);
    seedBooking();
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Hủy giao dịch đặt vé' }));

    await waitFor(() => expect(screen.getByText('Seat Map Page')).toBeDefined());
    expect(release).toHaveBeenCalledTimes(2);
    expect(useBookingStore.getState().holdIds).toEqual([]);
  });

  it('does not overwrite orderId on a replacement booking if an earlier createOrder resolves late', async () => {
    let resolveLateOrder!: (order: typeof pendingOrder) => void;
    (ordersApi.listFood as any).mockResolvedValue([]);
    (ordersApi.createOrder as any).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLateOrder = resolve;
        })
    );

    seedBooking();
    renderPage();

    fireEvent.click(confirmButton());
    await waitFor(() => expect(ordersApi.createOrder).toHaveBeenCalledTimes(1));

    // User replaces the booking in store with a newer hold for the same showtime before createOrder resolves
    useBookingStore
      .getState()
      .setHolds(['hold-new-1', 'hold-new-2'], new Date(Date.now() + 8 * 60 * 1000).toISOString());
    useBookingStore.getState().setSelectedSeats([
      { id: 'seat-9', label: 'E1', price: 105000, seat_type: 'vip' },
    ]);

    resolveLateOrder(pendingOrder);
    await waitFor(() => {
      expect(ordersApi.payOrder).not.toHaveBeenCalled();
    });

    expect(useBookingStore.getState().orderId).toBeNull();
    expect(useBookingStore.getState().holdIds).toEqual(['hold-new-1', 'hold-new-2']);
  });

  it('redirects to the stored pending order detail page on mount instead of creating another order', async () => {
    (ordersApi.listFood as any).mockResolvedValue([]);
    seedBooking();
    useBookingStore.getState().setOrderId('order-existing-1');

    const OrderIdSpy: React.FC = () => {
      const loc = useLocation();
      return <div data-testid="order-detail-route">{loc.pathname}</div>;
    };

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/checkout']}>
          <Routes>
            <Route path="/" element={<div>Home Page</div>} />
            <Route path="/orders/:orderId" element={<OrderIdSpy />} />
            <Route path="/checkout" element={<CheckoutPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('order-detail-route').textContent).toBe('/orders/order-existing-1');
    });
    expect(ordersApi.createOrder).not.toHaveBeenCalled();
  });

  it('records orderId when createOrder resolves after unmount and redirects on remount without duplicating orders', async () => {
    let resolveOrder!: (order: typeof pendingOrder) => void;
    (ordersApi.listFood as any).mockResolvedValue([]);
    (ordersApi.createOrder as any).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOrder = resolve;
        })
    );

    seedBooking();
    const { unmount } = renderPage();

    fireEvent.click(confirmButton());
    await waitFor(() => expect(ordersApi.createOrder).toHaveBeenCalledTimes(1));

    // User navigates away before POST /orders resolves
    unmount();

    resolveOrder(pendingOrder);
    await waitFor(() => {
      expect(useBookingStore.getState().orderId).toBe('order-123');
    });

    // Returning to /checkout redirects straight to /orders/order-123 instead of creating a duplicate order
    renderPage();
    expect(await screen.findByText('Order Detail Page')).toBeDefined();
    expect(ordersApi.createOrder).toHaveBeenCalledTimes(1);
  });

  it('ignores a late createOrder completion from account A if the active session switched to account B', async () => {
    let resolveOrderA!: (order: typeof pendingOrder) => void;
    (ordersApi.listFood as any).mockResolvedValue([]);
    (ordersApi.createOrder as any).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOrderA = resolve;
        })
    );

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

    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    seedBooking();
    renderPage();

    fireEvent.click(confirmButton());
    await waitFor(() => expect(ordersApi.createOrder).toHaveBeenCalledTimes(1));

    // Session transitions to account B while booking fields still exist in store
    useAuthStore.getState().login({
      access_token: 'token-b',
      token_type: 'bearer',
      expires_in: 1800,
      user: userB,
    });

    resolveOrderA(pendingOrder);
    await waitFor(() => {
      expect(ordersApi.payOrder).not.toHaveBeenCalled();
    });

    expect(useBookingStore.getState().orderId).toBeNull();
    expect(screen.queryByText(/CG12345678/)).toBeNull();
  });
});

const TicketsLocationSpy: React.FC = () => {
  const loc = useLocation();
  return <div data-testid="tickets-route">{loc.pathname + loc.search}</div>;
};

describe('CheckoutPage post-payment navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useBookingStore.getState().reset();
    useBookingStore.getState().setShowtime(mockShowtime);
    useBookingStore.getState().setSelectedSeats(mockSeats);
    useBookingStore.getState().setHolds(
      ['hold-1', 'hold-2'],
      new Date(Date.now() + 10 * 60 * 1000).toISOString()
    );

    (ordersApi.listFood as any).mockResolvedValue([]);
    (ordersApi.createOrder as any).mockResolvedValue({
      id: 'order-999',
      order_code: 'CG-ORD-999',
      showtime_id: mockShowtime.id,
      subtotal: 210000,
      discount: 0,
      total: 210000,
      payment_status: 'pending',
      order_status: 'pending_payment',
      created_at: new Date().toISOString(),
      items: [],
      seat_ids: ['seat-1', 'seat-2'],
    });
    (ordersApi.payOrder as any).mockResolvedValue({
      payment_id: 'pay-999',
      order_id: 'order-999',
      status: 'succeeded',
      amount: 210000,
      ticket_codes: ['CG-TKT-999'],
      qr_tokens: ['qr-999'],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('navigates to /tickets?new=... instead of / after successful payment', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/checkout']}>
          <Routes>
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/tickets" element={<TicketsLocationSpy />} />
            <Route path="/" element={<div data-testid="home-route">Home</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận thanh toán/i }));

    await waitFor(() => {
      expect(screen.getByTestId('tickets-route').textContent).toBe('/tickets?new=CG-TKT-999');
    });
    expect(screen.queryByTestId('home-route')).toBeNull();
  });
});
