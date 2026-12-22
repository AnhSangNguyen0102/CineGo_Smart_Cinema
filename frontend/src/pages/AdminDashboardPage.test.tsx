// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import AdminDashboardPage from './admin/AdminDashboardPage';
import * as adminApi from '../api/admin';

vi.mock('../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));

// Polyfill ResizeObserver for Recharts ResponsiveContainer in jsdom
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = ResizeObserverMock;

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(adminApi, 'listAdminMovies').mockResolvedValue({ items: [], total: 0, page: 1, page_size: 100 });
    vi.spyOn(adminApi, 'listAdminCinemas').mockResolvedValue([]);
    vi.spyOn(adminApi, 'getAdminDashboard').mockResolvedValue({
      revenue: 1500000,
      tickets_sold: 12,
      paid_orders: 5,
      occupancy_rate: 42.5,
      revenue_by_day: [{ date: '2026-12-08', revenue: 1500000, paid_orders: 5 }],
      top_movies: [
        { movie_id: 'm1', movie_title: 'Cosmic Horizon', revenue: 1500000, tickets_sold: 12 },
      ],
      showtime_occupancy: [
        {
          showtime_id: 's1',
          movie_title: 'Cosmic Horizon',
          cinema_name: 'CineGo District 1',
          hall_name: 'Hall 1',
          start_at: '2026-12-09T12:00:00Z',
          tickets_sold: 12,
          capacity: 40,
          occupancy_rate: 30,
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders KPI cards, top movies, and showtime occupancy table', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AdminDashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('42.5%')).not.toBeNull();
    expect(screen.getAllByText('Cosmic Horizon').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('12 / 40')).not.toBeNull();
    expect(screen.getByText('30.0%')).not.toBeNull();
  });

  it('shows only the validation message when date_from is after date_to', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AdminDashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('42.5%')).not.toBeNull();

    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-31' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-01' } });

    expect(
      await screen.findByText('Ngày bắt đầu không thể lớn hơn ngày kết thúc.')
    ).not.toBeNull();
    expect(screen.queryByText('Không thể tải dữ liệu Dashboard.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
  });
});
