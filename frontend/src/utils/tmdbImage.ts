/** TMDB image widths we use; smaller files for small slots keep pages light. */
export type TmdbSize = 'w92' | 'w185' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original';

/**
 * Ask TMDB for a smaller copy of the same image. URLs from elsewhere are returned unchanged.
 * Example: .../t/p/w500/abc.jpg -> .../t/p/w185/abc.jpg
 */
export function tmdbImage<T extends string | null | undefined>(url: T, size: TmdbSize): T {
  if (!url || !url.includes('image.tmdb.org/t/p/')) return url;
  return url.replace(/\/t\/p\/[^/]+\//, `/t/p/${size}/`) as T;
}
