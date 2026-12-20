import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  getCinemas,
  getMovies,
  getMovieById,
  getShowtimes,
  FetchMoviesParams,
  FetchMoviesResult,
  MOVIE_NOT_FOUND,
} from '../api/catalog';
import { CinemaOut, Movie, ShowtimeOut } from '../types/movie';


/**
 * Hook to fetch paginated/filtered movies list with caching.
 */
export function useMovies(params: FetchMoviesParams = {}) {
  return useQuery<FetchMoviesResult>({
    queryKey: ['movies', params],
    queryFn: () => getMovies(params),
    staleTime: 3 * 60 * 1000, // 3 minutes
    gcTime: 10 * 60 * 1000,
    retry: 1,
  });
}

/**
 * Catalog list with "load more": each page appends `pageSize` movies, ordered on the server.
 */
export function useInfiniteMovies(params: Omit<FetchMoviesParams, 'page'> = {}) {
  return useInfiniteQuery({
    queryKey: ['movies-infinite', params],
    queryFn: ({ pageParam }) => getMovies({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    staleTime: 3 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: 1,
  });
}

/**
 * Number of movies matching the filters, for tab badges. Fetches a single row.
 */
export function useMovieCount(params: Omit<FetchMoviesParams, 'page' | 'pageSize' | 'sort'>) {
  return useQuery({
    queryKey: ['movies-count', params],
    queryFn: () => getMovies({ ...params, page: 1, pageSize: 1 }),
    select: (res) => res.total,
    placeholderData: keepPreviousData,
    staleTime: 3 * 60 * 1000,
  });
}

/**
 * Daily stable pseudo-random seed generator (seeded by YYYY-MM-DD).
 */
function getDaySeed(): number {
  const dateStr = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash << 5) - hash + dateStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Hook for Hero Slider: selects exactly 5 movies using a stable daily shuffle.
 * Prioritizes now_showing movies with poster & description, filling with coming_soon.
 */
export function useFeaturedMovies() {
  return useQuery<Movie[]>({
    queryKey: ['featured-movies-ring-5', new Date().toISOString().slice(0, 10)],
    queryFn: async () => {
      const seed = getDaySeed();

      // 1. Fetch now_showing movies
      const nowShowingRes = await getMovies({ status: 'now_showing', pageSize: 25 });
      const nowShowingEligible = nowShowingRes.items.filter(
        (m) => Boolean(m.posterUrl) && Boolean(m.description)
      );
      const shuffledNowShowing = seededShuffle(nowShowingEligible, seed);

      const selected: Movie[] = shuffledNowShowing.slice(0, 5);

      // 2. If fewer than 5, fill with coming_soon movies
      if (selected.length < 5) {
        const comingSoonRes = await getMovies({ status: 'coming_soon', pageSize: 25 });
        const existingIds = new Set(selected.map((m) => m.id));
        const comingSoonEligible = comingSoonRes.items.filter(
          (m) => Boolean(m.posterUrl) && !existingIds.has(m.id)
        );
        const shuffledComingSoon = seededShuffle(comingSoonEligible, seed + 1);

        for (const m of shuffledComingSoon) {
          if (selected.length >= 5) break;
          selected.push(m);
        }
      }

      // 3. Fallback: if still fewer than 5, take any movies with poster
      if (selected.length < 5) {
        const existingIds = new Set(selected.map((m) => m.id));
        const remaining = [...nowShowingRes.items].filter((m) => !existingIds.has(m.id));
        for (const m of remaining) {
          if (selected.length >= 5) break;
          selected.push(m);
        }
      }

      return selected;
    },
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });
}

/**
 * Hook to extract available genres dynamically ONLY from distinct `genre` values in real data.
 * Shares one cached request (`['catalog-facets-movies']`) with `useLanguages()`.
 * Sorted alphabetically, deduplicated case-insensitively.
 */
export function useGenres() {
  const { data: genres = [] } = useQuery<FetchMoviesResult, Error, string[]>({
    queryKey: ['catalog-facets-movies'],
    queryFn: () => getMovies({ pageSize: 100 }),
    select: (res) => {
      const genreMap = new Map<string, string>();

      (res.items || []).forEach((m) => {
        if (m.genre && typeof m.genre === 'string') {
          const parts = m.genre.split(',').map((g) => g.trim()).filter(Boolean);
          parts.forEach((g) => {
            const key = g.toLowerCase();
            if (!genreMap.has(key)) {
              genreMap.set(key, g);
            }
          });
        }
      });

      return Array.from(genreMap.values()).sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      );
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  return genres;
}

/**
 * Hook to extract available languages dynamically from real movie data.
 * Shares one cached request (`['catalog-facets-movies']`) with `useGenres()`.
 */
export function useLanguages() {
  const { data: languages = [] } = useQuery<
    FetchMoviesResult,
    Error,
    Array<{ code: string; label: string }>
  >({
    queryKey: ['catalog-facets-movies'],
    queryFn: () => getMovies({ pageSize: 100 }),
    select: (res) => {
      const langMap = new Map<string, string>();
      (res.items || []).forEach((m) => {
        if (m.language && typeof m.language === 'string') {
          const code = m.language.trim().toLowerCase();
          if (code && !langMap.has(code)) {
            langMap.set(code, m.languageLabel || code.toUpperCase());
          }
        }
      });
      return Array.from(langMap.entries())
        .map(([code, label]) => ({ code, label }))
        .sort((a, b) => a.label.localeCompare(b.label));
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  return languages;
}

/**
 * Hook to fetch detail of a single movie.
 */
export function useMovieDetail(id: string | undefined) {
  return useQuery<Movie>({
    queryKey: ['movie-detail', id],
    queryFn: () => {
      if (!id) throw new Error('Movie ID is required');
      return getMovieById(id);
    },
    enabled: Boolean(id),
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error: unknown) => {
      const status = (error as { status?: number } | null)?.status;
      const message = (error as { message?: string } | null)?.message;
      if (message === MOVIE_NOT_FOUND || status === 404 || status === 422) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

/**
 * Hook to fetch a movie's upcoming showtimes. Kept short-lived because seat counts change.
 */
export function useShowtimes(movieId: string | undefined) {
  return useQuery<ShowtimeOut[]>({
    queryKey: ['movie-showtimes', movieId],
    queryFn: () => getShowtimes({ movieId }),
    enabled: Boolean(movieId),
    staleTime: 60 * 1000,
  });
}

/**
 * Hook to fetch active cinemas.
 */
export function useCinemas() {
  return useQuery<CinemaOut[]>({
    queryKey: ['cinemas'],
    queryFn: getCinemas,
    staleTime: 10 * 60 * 1000,
  });
}
