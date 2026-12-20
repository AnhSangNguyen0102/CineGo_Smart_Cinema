// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import StaffCheckInPage from './StaffCheckInPage';
import * as ticketsApi from '../api/tickets';

vi.mock('../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('StaffCheckInPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(ticketsApi, 'listStaffShowtimes').mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it('displays green valid, amber already_used, and red error check-in states', async () => {
    const checkInSpy = vi
      .spyOn(ticketsApi, 'checkInTicket')
      .mockResolvedValueOnce({
        result: 'checked_in',
        ticket_code: 'CG-TKT-001',
        movie_title: 'Cosmic Horizon',
        showtime_start: '2026-12-09T12:00:00Z',
        seat_label: 'E5',
        checked_in_at: '2026-12-09T11:45:00Z',
      })
      .mockResolvedValueOnce({
        result: 'already_used',
        ticket_code: 'CG-TKT-001',
        movie_title: 'Cosmic Horizon',
        showtime_start: '2026-12-09T12:00:00Z',
        seat_label: 'E5',
        checked_in_at: '2026-12-09T11:45:00Z',
      })
      .mockRejectedValueOnce({
        response: { data: { detail: 'Ticket belongs to a different showtime' } },
      });

    renderWithProviders(<StaffCheckInPage />);

    const input = screen.getByLabelText(/Nhập \/ Quét máy đọc mã vạch/i);
    const submitBtn = screen.getByRole('button', { name: /Xác nhận Soát vé/i });

    // 1. Valid check-in
    fireEvent.change(input, { target: { value: 'a'.repeat(64) } });
    fireEvent.click(submitBtn);
    await waitFor(() => expect(checkInSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/CHECK-IN THÀNH CÔNG/i)).not.toBeNull();
    expect(screen.getAllByText('CG-TKT-001').length).toBeGreaterThan(0);

    // 2. Already used
    fireEvent.change(input, { target: { value: 'a'.repeat(64) } });
    fireEvent.click(submitBtn);
    await waitFor(() => expect(checkInSpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/VÉ ĐÃ SỬ DỤNG TRƯỚC ĐÓ/i)).not.toBeNull();

    // 3. Error state
    fireEvent.change(input, { target: { value: 'b'.repeat(64) } });
    fireEvent.click(submitBtn);
    await waitFor(() => expect(checkInSpy).toHaveBeenCalledTimes(3));
    expect(await screen.findByText(/Soát vé thất bại/i)).not.toBeNull();
    expect(screen.getAllByText(/Ticket belongs to a different showtime/i).length).toBeGreaterThan(0);
  });
});
