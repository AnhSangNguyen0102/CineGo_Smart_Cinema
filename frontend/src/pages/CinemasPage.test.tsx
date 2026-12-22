// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import CinemasPage from './CinemasPage';
import * as catalogApi from '../api/catalog';

vi.mock('../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CinemasPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CinemasPage regressions (BUG-UC04-01 & BUG-UC04-02)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows ErrorState with Retry button when API is unreachable and recovers on retry', async () => {
    const cinemasSpy = vi
      .spyOn(catalogApi, 'getCinemas')
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce([
        {
          id: 'c1',
          name: 'CineGo Landmark 81',
          address: '720A Điện Biên Phủ',
          status: 'active',
        },
      ]);

    const futureStart = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    const futureEnd = new Date(Date.now() + 4 * 3600 * 1000).toISOString();
    const showtimesSpy = vi
      .spyOn(catalogApi, 'getShowtimes')
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce([
        {
          id: 'st1',
          movie_id: 'm1',
          movie_title: 'Avengers: Doomsday',
          cinema_id: 'c1',
          cinema_name: 'CineGo Landmark 81',
          hall_id: 'h1',
          hall_name: 'Hall 2',
          start_at: futureStart,
          end_at: futureEnd,
          language: 'en',
          base_price: 75000,
          available_seats: 40,
        },
      ]);

    renderPage();

    expect(await screen.findByText('Không tải được danh sách rạp và lịch chiếu')).not.toBeNull();
    expect(screen.queryByText('Không có suất chiếu phù hợp')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(await screen.findByText('Avengers: Doomsday')).not.toBeNull();
    expect(screen.getByText('Phòng 2')).not.toBeNull();
    expect(screen.queryByText('Hall 2')).toBeNull();
    expect(screen.getByText('Đang mở cửa').className).toContain('whitespace-nowrap');
    expect(cinemasSpy).toHaveBeenCalledTimes(2);
    expect(showtimesSpy).toHaveBeenCalledTimes(2);
  });
});
