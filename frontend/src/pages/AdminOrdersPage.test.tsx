// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import AdminOrdersPage from './admin/AdminOrdersPage';
import * as adminApi from '../api/admin';

vi.mock('../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));

describe('AdminOrdersPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows error state with retry button when API fails and recovers on retry', async () => {
    const spy = vi
      .spyOn(adminApi, 'listAdminOrders')
      .mockRejectedValueOnce({ response: { data: { detail: 'Database timeout' } } })
      .mockResolvedValueOnce([
        {
          id: 'o1',
          order_code: 'CG123456',
          user_email: 'guest@example.com',
          user_full_name: 'Nguyen Van A',
          showtime_id: 's1',
          movie_title: 'Spider-Man: Brand New',
          cinema_name: 'CineGo Landmark 81',
          hall_name: 'Hall 1',
          showtime_start_at: '2026-12-29T03:00:00Z',
          seat_ids: ['seat1'],
          seat_labels: ['A1'],
          subtotal: 95000,
          discount: 0,
          total: 95000,
          payment_status: 'paid',
          order_status: 'confirmed',
          items: [],
          created_at: '2026-12-20T03:00:00Z',
        },
      ]);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AdminOrdersPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Không thể tải danh sách đơn hàng.')).not.toBeNull();
    expect(screen.getByText('Database timeout')).not.toBeNull();
    expect(screen.queryByText('Không có đơn hàng nào khớp bộ lọc.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText('#CG123456')).not.toBeNull();
    expect(screen.getByText('Spider-Man: Brand New')).not.toBeNull();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
