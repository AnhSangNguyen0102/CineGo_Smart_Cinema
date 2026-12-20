// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TicketsPage from './TicketsPage';
import * as ticketsApi from '../api/tickets';

vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));
vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/layout/Footer', () => ({ default: () => null }));

vi.mock('../api/tickets', () => ({
  getMyTickets: vi.fn(),
  getTicketDetail: vi.fn(),
}));

function renderWithClient(ui: React.ReactElement, initialEntry = '/tickets') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        {ui}
      </MemoryRouter>
    </QueryClientProvider>
  );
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
});
