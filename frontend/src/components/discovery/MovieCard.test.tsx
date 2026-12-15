// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MovieCard from './MovieCard';
import { MovieOut, mapMovieOutToMovie } from '../../types/movie';

const raw: MovieOut = {
  id: 'mov-1',
  title: 'Wildwood',
  description: null,
  director: null,
  casts: null,
  genre: 'Animation',
  duration_minutes: 101,
  language: 'en',
  age_rating: 'PG',
  trailer_url: 'https://www.youtube.com/watch?v=abcdefghijk',
  poster_url: 'https://image.tmdb.org/t/p/w500/poster.jpg',
  status: 'coming_soon',
  release_date: '2026-10-24',
};

const renderCard = (overrides: Partial<MovieOut> = {}, onWatchTrailer = vi.fn()) =>
  render(
    <MemoryRouter>
      <MovieCard movie={mapMovieOutToMovie({ ...raw, ...overrides })} onWatchTrailer={onWatchTrailer} />
    </MemoryRouter>
  );

// SpotlightCard checks prefers-reduced-motion, which jsdom does not implement.
vi.mock('../effects/SpotlightCard', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('MovieCard', () => {
  afterEach(cleanup);

  it('shows the release date instead of a "coming soon" label on upcoming movies', () => {
    renderCard();
    expect(screen.getByText(/Khởi chiếu 24\/10/)).toBeDefined();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
  });

  it('keeps the meta line to genre and duration, without the language', () => {
    renderCard();
    expect(screen.getByText('Hoạt hình · 101 phút')).toBeDefined();
    expect(screen.queryByText(/tiếng anh|english/i)).toBeNull();
  });

  it('offers booking for now-showing movies and details for upcoming ones', () => {
    renderCard({ status: 'now_showing' });
    expect(screen.getByRole('link', { name: /Đặt vé/ }).getAttribute('href')).toBe('/movies/mov-1#showtimes');
    expect(screen.queryByText(/Khởi chiếu/)).toBeNull();
    cleanup();

    renderCard();
    expect(screen.getByRole('link', { name: /Chi tiết/ }).getAttribute('href')).toBe('/movies/mov-1');
  });

  it('opens the trailer from the quick actions', () => {
    const onWatchTrailer = vi.fn();
    renderCard({}, onWatchTrailer);
    fireEvent.click(screen.getByRole('button', { name: /Xem trailer/ }));
    expect(onWatchTrailer).toHaveBeenCalledWith(expect.objectContaining({ id: 'mov-1' }));
  });
});
