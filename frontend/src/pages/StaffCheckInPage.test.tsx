// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import StaffCheckInPage from './StaffCheckInPage';
import * as ticketsApi from '../api/tickets';
import StaffCheckInPage from './StaffCheckInPage';
import RoleRoute from '../components/auth/RoleRoute';
import { useAuthStore } from '../store/authStore';
import { checkInTicket, toCheckInPayload, type CheckInResult } from '../api/staff';

vi.mock('../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>


vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/staff/QrScanner', () => ({ default: () => <div data-testid="scanner" /> }));
vi.mock('../api/staff', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/staff')>()),
  checkInTicket: vi.fn(),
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
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.mocked(checkInTicket).mockReset();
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
});
