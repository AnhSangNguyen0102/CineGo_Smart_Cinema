// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import StaffCheckInPage from './StaffCheckInPage';
import RoleRoute from '../components/auth/RoleRoute';
import { useAuthStore } from '../store/authStore';
import { checkInTicket, listStaffShowtimes, toCheckInPayload, type CheckInResult } from '../api/staff';

vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/staff/QrScanner', () => ({ default: () => <div data-testid="scanner" /> }));
vi.mock('../api/staff', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/staff')>()),
  checkInTicket: vi.fn(),
  listStaffShowtimes: vi.fn(),
}));

const okResult: CheckInResult = {
  result: 'checked_in',
  ticket_code: 'TK56ECE589EC6FB1CA',
  movie_title: 'Dune: Part Two',
  showtime_start: '2026-12-19T13:30:00Z',
  seat_label: 'C8',
  checked_in_at: '2026-12-19T13:10:00Z',
  cinema_name: 'CineGo Landmark 81',
  hall_name: 'Hall 1',
  seat_type: 'vip',
};

function renderPage(role: string) {
  useAuthStore.setState({
    access_token: 'token',
    isAuthenticated: true,
    token_expires_at: Date.now() + 60_000,
    user: { id: 'u1', full_name: 'Gate Staff', email: 'staff@example.com', role } as never,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RoleRoute roles={['staff', 'admin']}>
          <StaffCheckInPage />
        </RoleRoute>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function typeCode(code: string) {
  fireEvent.change(screen.getByLabelText(/Nhập mã vé/), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: 'Soát vé' }));
}

describe('StaffCheckInPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-19T13:00:00Z'));
    vi.mocked(listStaffShowtimes).mockResolvedValue([]);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.mocked(checkInTicket).mockReset();
    vi.mocked(listStaffShowtimes).mockReset();
  });

  it('tells a long QR token apart from a typed ticket code', () => {
    expect(toCheckInPayload(' tk56ece589ec6fb1ca ')).toEqual({ ticket_code: 'TK56ECE589EC6FB1CA' });
    const token = 'x'.repeat(60);
    expect(toCheckInPayload(token)).toEqual({ qr_token: token });
  });

  it('admits a valid ticket typed by hand and lists it in the shift history', async () => {
    vi.mocked(checkInTicket).mockResolvedValueOnce(okResult);
    renderPage('staff');

    typeCode('tk56ece589ec6fb1ca');

    expect(await screen.findByText('Hợp lệ – mời vào')).toBeDefined();
    expect(checkInTicket).toHaveBeenCalledWith('tk56ece589ec6fb1ca');
    expect(screen.getByText('C8')).toBeDefined();
    expect(screen.getByText('VIP')).toBeDefined();
    expect(screen.getByText('CineGo Landmark 81 — Phòng 1')).toBeDefined();
    expect(screen.getByRole('list', { name: 'Lịch sử soát vé' }).textContent).toContain('C8 · Dune: Part Two');
  });

  it('warns when the ticket was already used', async () => {
    vi.mocked(checkInTicket).mockResolvedValueOnce({ ...okResult, result: 'already_used' });
    renderPage('staff');

    typeCode('TK56ECE589EC6FB1CA');

    expect(await screen.findByText('Vé đã được sử dụng')).toBeDefined();
    expect(screen.getByText(/Đã soát lúc/)).toBeDefined();
  });

  it('refuses an expired ticket with a clear reason', async () => {
    vi.mocked(checkInTicket).mockRejectedValueOnce({ response: { status: 410, data: { detail: 'Ticket has expired' } } });
    renderPage('admin');

    typeCode('TK0000000000000000');

    expect(await screen.findByText('Không cho vào')).toBeDefined();
    expect(screen.getAllByText('Vé đã hết hạn: suất chiếu đã kết thúc.').length).toBeGreaterThan(0);
  });

  it('keeps customers out', () => {
    renderPage('customer');
    expect(screen.getByText('Bạn không có quyền truy cập')).toBeDefined();
    expect(screen.queryByText('Soát vé')).toBeNull();
  });

  it('sends selected showtime_id to checkInTicket when staff picks a showtime', async () => {
    vi.mocked(listStaffShowtimes).mockResolvedValueOnce([
      {
        id: 'st-123',
        movie_id: 'm1',
        movie_title: 'Dune: Part Two',
        cinema_id: 'c1',
        cinema_name: 'CineGo Landmark 81',
        hall_id: 'h1',
        hall_name: 'Hall 1',
        start_at: '2026-12-19T13:30:00Z',
        end_at: '2026-12-19T16:00:00Z',
        language: 'English',
        base_price: 95000,
        available_seats: 12,
      },
    ]);
    vi.mocked(checkInTicket).mockResolvedValueOnce(okResult);
    renderPage('staff');

    const select = await screen.findByLabelText(/Suất chiếu đang soát/);
    await screen.findByRole('option', { name: /Dune: Part Two/ });
    fireEvent.change(select, { target: { value: 'st-123' } });
    typeCode('TK56ECE589EC6FB1CA');

    expect(await screen.findByText('Hợp lệ – mời vào')).toBeDefined();
    expect(checkInTicket).toHaveBeenCalledWith('TK56ECE589EC6FB1CA', 'st-123');
    expect(toCheckInPayload('TK56ECE589EC6FB1CA', 'st-123')).toEqual({
      ticket_code: 'TK56ECE589EC6FB1CA',
      showtime_id: 'st-123',
    });
  });
});
