import { describe, expect, it } from 'vitest';
import { tmdbImage } from './tmdbImage';

describe('tmdbImage', () => {
  it('swaps the TMDB size segment', () => {
    expect(tmdbImage('https://image.tmdb.org/t/p/w500/abc.jpg', 'w92')).toBe('https://image.tmdb.org/t/p/w92/abc.jpg');
    expect(tmdbImage('https://image.tmdb.org/t/p/original/abc.jpg', 'w342')).toBe(
      'https://image.tmdb.org/t/p/w342/abc.jpg'
    );
  });

  it('leaves other URLs and empty values alone', () => {
    expect(tmdbImage('/food/cola.svg', 'w92')).toBe('/food/cola.svg');
    expect(tmdbImage(null, 'w92')).toBeNull();
  });
});
