export type MovieStatus = 'now_showing' | 'coming_soon' | 'inactive';

/**
 * Raw Movie representation directly returned from the FastAPI backend (MovieOut).
 */
export interface MovieOut {
  id: string;
  title: string;
  description: string | null;
  director: string | null;
  casts: string | null;
  genre: string | null;
  duration_minutes: number;
  language: string | null;
  age_rating: string | null;
  trailer_url: string | null;
  poster_url: string | null;
  status: MovieStatus;
  /** Optional extras: rendered only when the API provides them. */
  backdrop_url?: string | null;
  release_date?: string | null;
  vote_average?: number | null;
}

/**
 * Paginated API response from GET /api/v1/movies.
 */
export interface MoviePageResponse {
  items: MovieOut[];
  page: number;
  page_size: number;
  total: number;
}

/**
 * Clean, idiomatic Frontend Movie model.
 */
export interface Movie {
  id: string;
  title: string;
  description: string | null;
  director: string | null;
  casts: string | null;
  castList: string[];
  genre: string | null;
  /** Vietnamese display label for `genre` (the raw value stays the filter key). */
  genreLabel: string | null;
  durationMinutes: number;
  durationFormatted: string;
  language: string | null;
  languageLabel: string;
  ageRating: string | null;
  trailerUrl: string | null;
  trailerEmbedUrl: string | null;
  posterUrl: string | null;
  backdropUrl?: string | null;
  /** ISO date (YYYY-MM-DD) of the theatrical release, when known. */
  releaseDate?: string | null;
  /** Audience score out of 10, when known. */
  rating?: number | null;
  heroImageUrl: string | null;
  durationMin?: number;
  status: MovieStatus;
}

/**
 * Raw ShowtimeOut from GET /api/v1/showtimes.
 */
export interface ShowtimeOut {
  id: string;
  movie_id: string;
  movie_title: string;
  cinema_id: string;
  cinema_name: string;
  hall_id: string;
  hall_name: string;
  start_at: string;
  end_at: string;
  language: string | null;
  base_price: string | number;
  available_seats: number;
}

/**
 * Raw CinemaOut from GET /api/v1/cinemas.
 */
export interface CinemaOut {
  id: string;
  name: string;
  address: string;
  status: string;
}

/**
 * Format duration minutes the way Vietnamese cinemas list it: "125 phút".
 */
export function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return 'Đang cập nhật';
  return `${minutes} phút`;
}

/** TMDB genre names (English) → Vietnamese labels. Unknown genres pass through. */
const GENRE_LABELS_VI: Record<string, string> = {
  action: 'Hành động',
  adventure: 'Phiêu lưu',
  animation: 'Hoạt hình',
  comedy: 'Hài',
  crime: 'Hình sự',
  documentary: 'Tài liệu',
  drama: 'Chính kịch',
  family: 'Gia đình',
  fantasy: 'Giả tưởng',
  history: 'Lịch sử',
  horror: 'Kinh dị',
  music: 'Âm nhạc',
  mystery: 'Bí ẩn',
  romance: 'Lãng mạn',
  'science fiction': 'Khoa học viễn tưởng',
  'tv movie': 'Phim truyền hình',
  thriller: 'Giật gân',
  war: 'Chiến tranh',
  western: 'Miền Tây',
};

export function formatGenre(genre: string | null): string | null {
  if (!genre) return null;
  const trimmed = genre.trim();
  return GENRE_LABELS_VI[trimmed.toLowerCase()] ?? trimmed;
}

/**
 * Convert ISO language code to a Vietnamese label via Intl.DisplayNames ("Tiếng Anh").
 */
export function formatLanguage(code: string | null): string {
  if (!code) return 'Chưa rõ';
  try {
    const displayNames = new Intl.DisplayNames(['vi'], { type: 'language' });
    const name = displayNames.of(code);
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

/**
 * Extract the 11-character video ID from standard YouTube URLs.
 */
function getYouTubeVideoId(url: string): string | null {
  // Pattern 1: https://www.youtube.com/watch?v=VIDEO_ID
  const watchMatch = url.match(/(?:watch\?v=|v\/|embed\/|youtu\.be\/|shorts\/)([a-zA-Z0-9_-]{11})/);
  return watchMatch ? watchMatch[1] : null;
}

/**
 * Extract YouTube embed URL from standard YouTube URLs.
 */
export function getYouTubeEmbedUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    // If it's already an embed URL
    if (url.includes('/embed/')) return url;

    const videoId = getYouTubeVideoId(url);
    if (videoId) {
      return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`;
    }
  } catch {
    // fallback
  }
  return null;
}

/**
 * Get the 16:9 thumbnail YouTube publishes for every video.
 */
export function getYouTubeThumbnailUrl(url: string | null): string | null {
  const videoId = url ? getYouTubeVideoId(url) : null;
  return videoId ? `https://img.youtube.com/vi/${videoId}/mqdefault.jpg` : null;
}

/**
 * Map raw backend MovieOut to frontend Movie model.
 */
export function mapMovieOutToMovie(raw: MovieOut): Movie {
  const castList = raw.casts
    ? raw.casts
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    : [];

  const trailerEmbedUrl = getYouTubeEmbedUrl(raw.trailer_url);

  // Use higher resolution /w780/ for hero image if it is a TMDB URL
  const heroImageUrl = raw.poster_url
    ? raw.poster_url.replace('/w500/', '/w780/')
    : null;

  return {
    id: raw.id,
    title: raw.title || 'Chưa có tên',
    description: raw.description,
    director: raw.director,
    casts: raw.casts,
    castList,
    genre: raw.genre ? raw.genre.trim() : null,
    genreLabel: formatGenre(raw.genre),
    durationMinutes: raw.duration_minutes || 0,
    durationFormatted: formatDuration(raw.duration_minutes),
    language: raw.language,
    languageLabel: formatLanguage(raw.language),
    ageRating: raw.age_rating,
    trailerUrl: raw.trailer_url,
    trailerEmbedUrl,
    posterUrl: raw.poster_url,
    backdropUrl: raw.backdrop_url || null,
    releaseDate: raw.release_date || null,
    rating: typeof raw.vote_average === 'number' && raw.vote_average > 0 ? raw.vote_average : null,
    heroImageUrl,
    durationMin: raw.duration_minutes || 0,
    status: raw.status,
  };
}

/**
 * Widescreen image candidates for a movie, best first: the provider backdrop, then the
 * trailer's full-HD YouTube frame. Callers fall back to a blurred poster when all fail.
 */
export function getWidescreenImageCandidates(movie: Movie): string[] {
  const candidates: string[] = [];
  if (movie.backdropUrl) candidates.push(movie.backdropUrl);
  const thumb = getYouTubeThumbnailUrl(movie.trailerUrl);
  if (thumb) candidates.push(thumb.replace('/mqdefault.jpg', '/maxresdefault.jpg'));
  return candidates;
}
