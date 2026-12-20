// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TicketsPage from './TicketsPage';
import AuthInitializer from '../components/auth/AuthInitializer';
import { useAuthStore } from '../store/authStore';
import { ticketDetailQueryKey } from '../utils/customerCache';
import * as ticketsApi from '../api/tickets';
import * as authApi from '../api/auth';

vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));
vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/layout/Footer', () => ({ default: () => null }));

vi.mock('../api/tickets', () => ({
  getMyTickets: vi.fn(),
  getTicketDetail: vi.fn(),
}));

vi.mock('../api/auth', () => ({
  me: vi.fn(),
}));

type RouterInitialEntry = NonNullable<
  React.ComponentProps<typeof MemoryRouter>['initialEntries']
>[number];

function renderWithClient(
  ui: React.ReactElement,
  initialEntry: RouterInitialEntry = '/tickets',
  queryClient?: QueryClient
) {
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
        <MemoryRouter initialEntries={[initialEntry]}>
          {ui}
        </MemoryRouter>
      </QueryClientProvider>
    ),
  };
}

const mockTickets: ticketsApi.TicketItem[] = [
  {
    ticket_code: 'TK_ISSUED',
    status: 'issued',
    movie_title: 'Dune: Part Two',
    cinema_name: 'CineGo Landmark 81',
    hall_name: 'Hall 1',
    start_at: '2026-11-25T12:00:00Z', // 19:00 VN, Thứ 4, 25/11/2026
    seat_label: 'D5',
    qr_token: 'qr-token-issued-1234567890',
    checked_in_at: null,
    poster_url: 'https://image.tmdb.org/t/p/w500/dune.jpg',
  },
  {
    ticket_code: 'TK_CHECKED_IN',
    status: 'checked_in',
    movie_title: 'Lật Mặt 7',
    cinema_name: 'CineGo Thủ Đức',
    hall_name: 'Hall 2',
    start_at: '2026-11-24T10:00:00Z', // 17:00 VN, Thứ 3, 24/11/2026
    seat_label: 'F1',
    qr_token: 'qr-token-checked-1234567890',
    checked_in_at: '2026-11-24T09:45:00Z', // 16:45 VN
    poster_url: null,
  },
  {
    ticket_code: 'TK_EXPIRED',
    status: 'expired',
    movie_title: 'Deadpool 3',
    cinema_name: 'CineGo Landmark 81',
    hall_name: 'Hall 1',
    start_at: '2026-11-20T03:00:00Z', // 10:00 VN
    seat_label: 'A1',
    qr_token: 'qr-token-expired-1234567890',
    checked_in_at: null,
    poster_url: null,
  },
  {
    ticket_code: 'TK_CANCELLED',
    status: 'cancelled',
    movie_title: 'Kung Fu Panda 4',
    cinema_name: 'CineGo Thủ Đức',
    hall_name: 'Hall 2',
    start_at: '2026-11-21T06:30:00Z', // 13:30 VN
    seat_label: 'B3',
    qr_token: 'qr-token-cancelled-1234567890',
    checked_in_at: null,
    poster_url: null,
  },
];

describe('TicketsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Pin "now" to 22/11/2026 so the fixture dates stay upcoming/past regardless of the real date.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-22T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    useAuthStore.getState().logout();
    cleanup();
  });

  it('renders EmptyState when user has no tickets', async () => {
    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce([]);

    renderWithClient(<TicketsPage />);

    expect(await screen.findByText('Chưa có vé nào')).toBeDefined();
    expect(screen.getByText('Khám phá phim')).toBeDefined();
  });

  it('renders all TicketOut fields with Vietnam timezone and Vietnamese status badges', async () => {
    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce(mockTickets);

    renderWithClient(<TicketsPage />);

    // Show every ticket, not just the upcoming ones
    await screen.findByText('Dune: Part Two');
    fireEvent.click(screen.getByRole('tab', { name: /Tất cả/ }));

    // 1. Only a short code is shown on the card, never the full ticket code
    expect(screen.getByText('#TK_ISSUE')).toBeDefined();
    expect(screen.queryByText('TK_ISSUED')).toBeNull();
    expect(screen.queryByText('TK_CHECKED_IN')).toBeNull();

    // 2. movie_title
    expect(screen.getByText('Dune: Part Two')).toBeDefined();
    expect(screen.getByText('Lật Mặt 7')).toBeDefined();

    // 3 & 4. cinema_name & hall_name, with the hall in Vietnamese
    expect(screen.getAllByText(/CineGo Landmark 81 — Phòng 1/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/CineGo Thủ Đức — Phòng 2/).length).toBeGreaterThan(0);

    // 5. start_at in Vietnam timezone (HH:mm & Thứ X, DD/MM/YYYY)
    expect(screen.getByText('19:00')).toBeDefined();
    expect(screen.getByText(/Thứ 4, 25\/11\/2026/)).toBeDefined();
    expect(screen.getByText('17:00')).toBeDefined();
    expect(screen.getByText(/Thứ 3, 24\/11\/2026/)).toBeDefined();

    // 6. seat_label
    expect(screen.getByText('D5')).toBeDefined();
    expect(screen.getByText('F1')).toBeDefined();

    // 7. status badges in Vietnamese; only the upcoming ticket is "issued" green
    expect(screen.getByText('Đã phát hành')).toBeDefined();
    expect(screen.getByText('Đã sử dụng')).toBeDefined();
    expect(screen.getByText('Hết hạn')).toBeDefined();
    expect(screen.getByText('Đã hủy')).toBeDefined();

    // Countdown for the upcoming ticket (25/11 19:00, now 22/11)
    expect(screen.getByText('Còn 3 ngày')).toBeDefined();

    // 8. checked_in_at
    expect(screen.getByText(/Đã check-in: 24\/11\/2026 16:45/)).toBeDefined();
  });

  it('splits tickets into upcoming (soonest first) and history tabs', async () => {
    // Ticket 1: 3 days in future
    // Ticket 2: 1 day in future (soonest upcoming)
    // Ticket 3: in the past
    const dayMs = 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const unsortedTickets: ticketsApi.TicketItem[] = [
      {
        ticket_code: 'TK_FUTURE_LATER',
        status: 'issued',
        movie_title: 'Movie Later',
        cinema_name: 'Cinema A',
        hall_name: 'Hall 1',
        start_at: new Date(nowMs + 5 * dayMs).toISOString(),
        seat_label: 'A1',
        qr_token: 'token-later',
        checked_in_at: null,
      },
      {
        ticket_code: 'TK_PAST',
        status: 'expired',
        movie_title: 'Movie Past',
        cinema_name: 'Cinema A',
        hall_name: 'Hall 1',
        start_at: new Date(nowMs - 5 * dayMs).toISOString(),
        seat_label: 'A2',
        qr_token: 'token-past',
        checked_in_at: null,
      },
      {
        ticket_code: 'TK_FUTURE_SOONEST',
        status: 'issued',
        movie_title: 'Movie Soonest',
        cinema_name: 'Cinema A',
        hall_name: 'Hall 1',
        start_at: new Date(nowMs + 1 * dayMs).toISOString(),
        seat_label: 'A3',
        qr_token: 'token-soon',
        checked_in_at: null,
      },
    ];

    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce(unsortedTickets);

    renderWithClient(<TicketsPage />);

    await screen.findByText('Movie Soonest');

    const titles = () => screen.getAllByRole('heading', { level: 2 }).map((el) => el.textContent);

    // Default tab: upcoming, soonest first, with counts on the tabs
    expect(titles()).toEqual(['Movie Soonest', 'Movie Later']);
    expect(screen.getByRole('tab', { name: /Sắp chiếu/ }).textContent).toContain('2');
    expect(screen.getByRole('tab', { name: /Lịch sử/ }).textContent).toContain('1');

    fireEvent.click(screen.getByRole('tab', { name: /Lịch sử/ }));
    expect(titles()).toEqual(['Movie Past']);

    fireEvent.click(screen.getByRole('tab', { name: /Tất cả/ }));
    expect(titles()).toEqual(['Movie Soonest', 'Movie Later', 'Movie Past']);
  });

  it('opens on the history tab when there is nothing upcoming, and greys a past issued ticket', async () => {
    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce([
      { ...mockTickets[0], start_at: '2026-11-20T12:00:00Z' },
    ]);

    renderWithClient(<TicketsPage />);

    await screen.findByText('Dune: Part Two');
    expect(screen.getByRole('tab', { name: /Lịch sử/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Hết hạn')).toBeDefined();
    expect(screen.queryByText('Đã phát hành')).toBeNull();
    expect(screen.getByRole('button', { name: /Xem chi tiết/ })).toBeDefined();
  });

  it('highlights tickets specified in ?new= query parameter', async () => {
    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce(mockTickets);

    renderWithClient(<TicketsPage />, '/tickets?new=TK_ISSUED');

    await screen.findByText('Dune: Part Two');

    // Success alert banner is displayed
    expect(screen.getByText('Đặt vé thành công!')).toBeDefined();

    // "✨ Mới" badge is displayed for the matching ticket
    expect(screen.getByText('✨ Mới')).toBeDefined();

    // The banner can be dismissed
    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(screen.queryByText('Đặt vé thành công!')).toBeNull();
  });

  it('opens detail modal, calls GET /tickets/{ticket_code}, and displays large QR code with qr_token and ticket_code', async () => {
    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce(mockTickets);

    const detailedTicket: ticketsApi.TicketItem = {
      ...mockTickets[0],
      qr_token: 'fresh-qr-token-from-get-ticket-detail',
    };
    vi.mocked(ticketsApi.getTicketDetail).mockResolvedValueOnce(detailedTicket);

    renderWithClient(<TicketsPage />);

    await screen.findByText('Dune: Part Two');

    // Click "Xem QR" button for TK_ISSUED
    const qrButtons = screen.getAllByRole('button', { name: /xem qr/i });
    fireEvent.click(qrButtons[0]);

    // Modal dialog is opened
    expect(await screen.findByRole('dialog')).toBeDefined();
    expect(screen.getByText('Chi tiết vé điện tử')).toBeDefined();

    // Verify GET /tickets/TK_ISSUED was called
    await waitFor(() => {
      expect(ticketsApi.getTicketDetail).toHaveBeenCalledWith('TK_ISSUED');
    });

    // Verify ticket_code is displayed in the modal
    expect(await screen.findByText('TK_ISSUED')).toBeDefined();

    // The raw QR token is kept out of the way, under "Dữ liệu kỹ thuật"
    const token = await screen.findByText('fresh-qr-token-from-get-ticket-detail');
    expect(token.closest('details')).not.toBeNull();

    // Boarding-pass facts; no "not checked in yet" line for an unused ticket
    expect(screen.getByText('Phòng 1')).toBeDefined();
    expect(screen.queryByText(/Chưa check-in/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Sao chép mã vé' })).toBeDefined();
    expect(screen.getByRole('button', { name: /Tải ảnh vé/ })).toBeDefined();

    // Close modal
    const closeBtn = screen.getByRole('button', { name: /đóng modal qr/i });
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('renders poster image when poster_url is provided, and fallback when poster_url is null', async () => {
    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce(mockTickets);

    renderWithClient(<TicketsPage />);

    const poster = await screen.findByAltText('Dune: Part Two');
    expect(poster.getAttribute('src')).toBe('https://image.tmdb.org/t/p/w342/dune.jpg');
    fireEvent.click(screen.getByRole('tab', { name: /Tất cả/ }));

    // Fallback block for ticket without poster
    expect(screen.getAllByText('CineGo').length).toBeGreaterThan(0);
  });

  it('flips between seats of the same showtime inside the ticket modal', async () => {
    const second: ticketsApi.TicketItem = { ...mockTickets[0], ticket_code: 'TK_ISSUED_2', seat_label: 'D6' };
    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce([...mockTickets, second]);
    vi.mocked(ticketsApi.getTicketDetail).mockImplementation(async (code) =>
      code === 'TK_ISSUED_2' ? second : mockTickets[0]
    );

    renderWithClient(<TicketsPage />);
    await screen.findAllByText('Dune: Part Two');

    fireEvent.click(screen.getAllByRole('button', { name: /xem qr/i })[0]);
    expect(await screen.findByText('Ghế D5 (1/2)')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Vé tiếp theo' }));
    expect(await screen.findByText('Ghế D6 (2/2)')).toBeDefined();
    expect(await screen.findByText('TK_ISSUED_2')).toBeDefined();
  });

  it('closes the open TicketDetailModal and evicts ticket-detail cache when switching accounts', async () => {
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

    const sharedClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000, gcTime: 60_000 } },
    });
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    vi.mocked(ticketsApi.getMyTickets)
      .mockResolvedValueOnce([mockTickets[0]])
      .mockResolvedValueOnce([]);
    vi.mocked(ticketsApi.getTicketDetail).mockResolvedValueOnce(mockTickets[0]);

    const { rerender } = renderWithClient(
      <AuthInitializer>
        <TicketsPage />
      </AuthInitializer>,
      '/tickets',
      sharedClient
    );

    await screen.findByText('Dune: Part Two');
    fireEvent.click(screen.getByRole('button', { name: /xem qr/i }));
    expect(await screen.findByRole('dialog')).toBeDefined();
    expect(await screen.findByText('TK_ISSUED')).toBeDefined();
    expect(sharedClient.getQueryData(ticketDetailQueryKey(userA.id, 'TK_ISSUED'))).toBeDefined();

    // Switch account while TicketDetailModal is open
    useAuthStore.getState().login({
      access_token: 'token-b',
      token_type: 'bearer',
      expires_in: 1800,
      user: userB,
    });

    rerender(
      <QueryClientProvider client={sharedClient}>
        <MemoryRouter initialEntries={['/tickets']}>
          <AuthInitializer>
            <TicketsPage />
          </AuthInitializer>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(sharedClient.getQueryData(ticketDetailQueryKey(userA.id, 'TK_ISSUED'))).toBeUndefined();
    expect(await screen.findByText('Chưa có vé nào')).toBeDefined();
  });

  it('resolves handed-off order tickets outside the newest 50 via getTicketDetail and opens QR modal with sibling navigation', async () => {
    const olderTicket1: ticketsApi.TicketItem = {
      ticket_code: 'TK_OLD_1',
      status: 'issued',
      movie_title: 'Advance Premiere',
      cinema_name: 'CineGo Landmark 81',
      hall_name: 'Hall 3',
      start_at: '2026-12-10T12:00:00Z',
      seat_label: 'C4',
      qr_token: 'qr-old-1',
      checked_in_at: null,
    };
    const olderTicket2: ticketsApi.TicketItem = {
      ...olderTicket1,
      ticket_code: 'TK_OLD_2',
      seat_label: 'C5',
      qr_token: 'qr-old-2',
    };

    // Page 1 contains only newer tickets (neither TK_OLD_1 nor TK_OLD_2)
    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce([mockTickets[0]]);
    vi.mocked(ticketsApi.getTicketDetail).mockImplementation(async (code) => {
      if (code === 'TK_OLD_1') return olderTicket1;
      if (code === 'TK_OLD_2') return olderTicket2;
      throw new Error('Not found');
    });

    renderWithClient(<TicketsPage />, {
      pathname: '/tickets',
      state: { ticketCodes: ['TK_OLD_1', 'TK_OLD_2'] },
    });

    // Modal auto-opens for the first handed-off ticket
    expect(await screen.findByRole('dialog')).toBeDefined();
    expect(await screen.findByText('TK_OLD_1')).toBeDefined();
    expect(await screen.findByText('Ghế C4 (1/2)')).toBeDefined();

    // Sibling flipping works across both handed-off tickets
    fireEvent.click(screen.getByRole('button', { name: 'Vé tiếp theo' }));
    expect(await screen.findByText('Ghế C5 (2/2)')).toBeDefined();
    expect(await screen.findByText('TK_OLD_2')).toBeDefined();
  });

  it('retains and displays failed handed-off ticket codes alongside resolved tickets with per-ticket retry', async () => {
    const olderTicket1: ticketsApi.TicketItem = {
      ticket_code: 'TK_OLD_OK',
      status: 'issued',
      movie_title: 'Advance Premiere',
      cinema_name: 'CineGo Landmark 81',
      hall_name: 'Hall 3',
      start_at: '2026-12-10T12:00:00Z',
      seat_label: 'C4',
      qr_token: 'qr-old-ok',
      checked_in_at: null,
    };
    const olderTicket2: ticketsApi.TicketItem = {
      ...olderTicket1,
      ticket_code: 'TK_OLD_FAIL',
      seat_label: 'C5',
      qr_token: 'qr-old-fail',
    };

    vi.mocked(ticketsApi.getMyTickets).mockResolvedValueOnce([mockTickets[0]]);
    vi.mocked(ticketsApi.getTicketDetail)
      .mockImplementationOnce(async () => olderTicket1)
      .mockRejectedValueOnce(new Error('Temporary error'))
      .mockImplementation(async (code) =>
        code === 'TK_OLD_FAIL' ? olderTicket2 : olderTicket1
      );

    renderWithClient(<TicketsPage />, {
      pathname: '/tickets',
      state: { ticketCodes: ['TK_OLD_OK', 'TK_OLD_FAIL'] },
    });

    // Close the auto-opened modal so we can inspect the main page recovery UI
    const closeBtn = await screen.findByRole('button', { name: /đóng modal qr/i });
    fireEvent.click(closeBtn);

    // Resolved handed-off ticket is displayed alongside the failed ticket's code and retry button
    expect(await screen.findByText('Advance Premiere')).toBeDefined();
    expect(await screen.findByText('TK_OLD_FAIL')).toBeDefined();
    const retryFailedBtn = screen.getByRole('button', { name: /Thử lại vé TK_OLD_FAIL/ });

    // Retry loads the failed ticket and clears its inline failure entry
    fireEvent.click(retryFailedBtn);

    await waitFor(() => {
      expect(ticketsApi.getTicketDetail).toHaveBeenCalledWith('TK_OLD_FAIL');
      expect(screen.queryByRole('button', { name: /Thử lại vé TK_OLD_FAIL/ })).toBeNull();
    });
    expect(await screen.findByText('C5')).toBeDefined();
  });

  it('keeps initial list failure visible with refetch retry even when handed-off tickets resolve', async () => {
    const olderTicket: ticketsApi.TicketItem = {
      ticket_code: 'TK_OLD_1',
      status: 'issued',
      movie_title: 'Handed Off Movie',
      cinema_name: 'CineGo Landmark 81',
      hall_name: 'Hall 3',
      start_at: '2026-12-10T12:00:00Z',
      seat_label: 'C4',
      qr_token: 'qr-old-1',
      checked_in_at: null,
    };

    vi.mocked(ticketsApi.getMyTickets)
      .mockRejectedValueOnce(new Error('Initial list down'))
      .mockResolvedValueOnce([mockTickets[0]]);
    vi.mocked(ticketsApi.getTicketDetail).mockResolvedValue(olderTicket);

    renderWithClient(<TicketsPage />, {
      pathname: '/tickets',
      state: { ticketCodes: ['TK_OLD_1'] },
    });

    // Close the auto-opened modal
    fireEvent.click(await screen.findByRole('button', { name: /đóng modal qr/i }));

    // Handed-off ticket stays visible AND initial list failure remains visible with retry
    expect(await screen.findByText('Handed Off Movie')).toBeDefined();
    expect(screen.getByText('Không thể tải đầy đủ danh sách vé')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Thử tải lại danh sách/ }));

    await waitFor(() => {
      expect(ticketsApi.getMyTickets).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Dune: Part Two')).toBeDefined();
    expect(screen.queryByText('Không thể tải đầy đủ danh sách vé')).toBeNull();
  });

  it('clears router-state ticket handoff when switching accounts so account B never requests account A tickets', async () => {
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
    const olderTicket: ticketsApi.TicketItem = {
      ticket_code: 'TK_USER_A_ONLY',
      status: 'issued',
      movie_title: 'User A Private Premiere',
      cinema_name: 'CineGo Landmark 81',
      hall_name: 'Hall 3',
      start_at: '2026-12-10T12:00:00Z',
      seat_label: 'C4',
      qr_token: 'qr-user-a',
      checked_in_at: null,
    };

    const sharedClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000, gcTime: 60_000 } },
    });
    useAuthStore.getState().login({
      access_token: 'token-a',
      token_type: 'bearer',
      expires_in: 1800,
      user: userA,
    });
    vi.mocked(authApi.me).mockResolvedValue(userA);
    vi.mocked(ticketsApi.getMyTickets)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    vi.mocked(ticketsApi.getTicketDetail).mockResolvedValueOnce(olderTicket);

    const { rerender } = renderWithClient(
      <AuthInitializer>
        <TicketsPage />
      </AuthInitializer>,
      {
        pathname: '/tickets',
        state: { ticketCodes: ['TK_USER_A_ONLY'], ownerUserId: userA.id },
      },
      sharedClient
    );

    expect(await screen.findByText('TK_USER_A_ONLY')).toBeDefined();
    expect(ticketsApi.getTicketDetail).toHaveBeenCalledTimes(1);

    // Switch account to user B
    useAuthStore.getState().login({
      access_token: 'token-b',
      token_type: 'bearer',
      expires_in: 1800,
      user: userB,
    });

    rerender(
      <QueryClientProvider client={sharedClient}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/tickets',
              state: { ticketCodes: ['TK_USER_A_ONLY'], ownerUserId: userA.id },
            },
          ]}
        >
          <AuthInitializer>
            <TicketsPage />
          </AuthInitializer>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Chưa có vé nào')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('User A Private Premiere')).toBeNull();
    expect(ticketsApi.getTicketDetail).toHaveBeenCalledTimes(1);
  });

  it('supports loading more tickets when page 1 reaches the 50-ticket limit', async () => {
    const page1: ticketsApi.TicketItem[] = Array.from({ length: 50 }, (_, idx) => ({
      ...mockTickets[0],
      ticket_code: `TK_P1_${idx + 1}`,
      seat_label: `A${idx + 1}`,
    }));
    const page2: ticketsApi.TicketItem[] = [
      {
        ...mockTickets[0],
        ticket_code: 'TK_P2_51',
        movie_title: 'Page Two Movie',
        seat_label: 'Z9',
      },
    ];

    vi.mocked(ticketsApi.getMyTickets)
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2);

    renderWithClient(<TicketsPage />);

    expect(await screen.findByText('A1')).toBeDefined();
    const loadMoreBtn = screen.getByRole('button', { name: /Tải thêm vé/ });
    fireEvent.click(loadMoreBtn);

    await waitFor(() => {
      expect(ticketsApi.getMyTickets).toHaveBeenCalledWith(2, 50);
    });
    expect(await screen.findByText('Page Two Movie')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Tải thêm vé/ })).toBeNull();
  });

  it('keeps already-loaded tickets and QR actions visible when loading the next page fails, and lets user retry', async () => {
    const page1: ticketsApi.TicketItem[] = Array.from({ length: 50 }, (_, idx) => ({
      ...mockTickets[0],
      ticket_code: `TK_P1_${idx + 1}`,
      seat_label: `A${idx + 1}`,
    }));
    const page2: ticketsApi.TicketItem[] = [
      {
        ...mockTickets[0],
        ticket_code: 'TK_P2_51',
        movie_title: 'Recovered Page Two Movie',
        seat_label: 'Z9',
      },
    ];

    vi.mocked(ticketsApi.getMyTickets)
      .mockResolvedValueOnce(page1)
      .mockRejectedValueOnce(new Error('Network blip'))
      .mockResolvedValueOnce(page2);

    renderWithClient(<TicketsPage />);

    expect(await screen.findByText('A1')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Tải thêm vé/ }));

    // Inline error appears while page 1 tickets and QR buttons remain accessible
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.getByText('A1')).toBeDefined();
    expect(screen.getAllByRole('button', { name: /Xem QR/i }).length).toBe(50);

    // Retry loading page 2
    fireEvent.click(screen.getByRole('button', { name: /Thử tải thêm lại/ }));

    await waitFor(() => {
      expect(ticketsApi.getMyTickets).toHaveBeenCalledWith(2, 50);
    });
    expect(await screen.findByText('Recovered Page Two Movie')).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
