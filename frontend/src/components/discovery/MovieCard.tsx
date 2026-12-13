import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Film, Info, Play, Ticket } from 'lucide-react';
import { Movie } from '../../types/movie';
import { formatReleaseDay } from '../../utils/formatters';
import AgeRatingBadge from '../ui/AgeRatingBadge';
import SpotlightCard from '../effects/SpotlightCard';
import { tmdbImage } from '../../utils/tmdbImage';

interface MovieCardProps {
  movie: Movie;
  onWatchTrailer?: (movie: Movie) => void;
}

// Hidden by opacity only (not visibility) so keyboard focus can still reach the buttons;
// they take clicks only while shown, so a tap on a touch screen opens the poster link.
const actionClass =
  'pointer-events-none group-focus-within:pointer-events-auto [@media(hover:hover)]:group-hover:pointer-events-auto inline-flex items-center justify-center gap-1.5 w-32 max-w-[85%] py-2 rounded-full text-xs font-bold transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

export const MovieCard: React.FC<MovieCardProps> = ({ movie, onWatchTrailer }) => {
  const [imageError, setImageError] = useState(false);
  const isNowShowing = movie.status === 'now_showing';
  const posterSrc = !imageError && movie.posterUrl ? tmdbImage(movie.posterUrl, 'w342') : null;
  const releaseDay = !isNowShowing ? formatReleaseDay(movie.releaseDate) : null;
  const detailHref = `/movies/${movie.id}`;

  // Genre · duration only: language is left out so the line never overflows.
  const meta = [movie.genreLabel, movie.durationMinutes > 0 ? movie.durationFormatted : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <SpotlightCard
      spotlightRadius={240}
      spotlightColor="rgba(245, 179, 1, 0.14)"
      borderGlowColor="rgba(245, 179, 1, 0.4)"
      hoverScale={1.025}
      className="h-full"
    >
      <article className="group relative flex flex-col h-full rounded-card bg-cinema-card border border-cinema-border/80 hover:border-cinema-muted/40 overflow-hidden transition-all duration-300 hover:shadow-xl hover:shadow-black/60">
        {/* 2:3 poster */}
        <div className="relative w-full aspect-[2/3] bg-cinema-surface overflow-hidden">
          <Link to={detailHref} tabIndex={-1} aria-hidden="true" className="absolute inset-0">
            {posterSrc ? (
              <img
                src={posterSrc}
                alt=""
                onError={() => setImageError(true)}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-b from-cinema-surface to-cinema-card text-center">
                <Film className="w-10 h-10 text-cinema-muted/50 mb-2" />
                <span className="text-xs text-cinema-muted line-clamp-2 px-1">{movie.title}</span>
              </div>
            )}
          </Link>

          {/* Top-left: the only badge on the artwork */}
          {movie.ageRating && (
            <div className="absolute top-2 left-2 z-10 pointer-events-none">
              <AgeRatingBadge
                rating={movie.ageRating}
                size="sm"
                className="bg-black/45 backdrop-blur-md border-white/20"
              />
            </div>
          )}

          {/* Bottom: release date for upcoming movies */}
          {releaseDay && (
            <div className="absolute bottom-2 left-2 z-10 pointer-events-none transition-opacity duration-200 group-hover:opacity-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/55 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white">
                <CalendarDays className="w-3 h-3" />
                Khởi chiếu {releaseDay}
              </span>
            </div>
          )}

          {/* Hover / keyboard-focus quick actions */}
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-gradient-to-t from-black/90 via-black/60 to-black/30 opacity-0 transition-opacity duration-200 pointer-events-none group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
            {isNowShowing ? (
              <Link
                to={`${detailHref}#showtimes`}
                className={`${actionClass} bg-brand hover:bg-brand-600 text-white shadow-lg shadow-brand/40`}
              >
                <Ticket className="w-3.5 h-3.5" />
                Đặt vé
              </Link>
            ) : (
              <Link
                to={detailHref}
                className={`${actionClass} bg-white text-black hover:bg-slate-100`}
              >
                <Info className="w-3.5 h-3.5" />
                Chi tiết
              </Link>
            )}
            {movie.trailerEmbedUrl && onWatchTrailer && (
              <button
                type="button"
                onClick={() => onWatchTrailer(movie)}
                className={`${actionClass} bg-white/15 hover:bg-white/25 border border-white/30 text-white backdrop-blur-md cursor-pointer`}
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Xem trailer
              </button>
            )}
          </div>
        </div>

        {/* Info: fixed two-line title height keeps every card in the row aligned */}
        <div className="p-3 sm:p-3.5 flex flex-col gap-1">
          <Link
            to={detailHref}
            className="block min-h-[2.75rem] text-sm sm:text-base font-bold text-cinema-text hover:text-brand line-clamp-2 leading-snug transition-colors focus:outline-none focus-visible:text-brand"
            title={movie.title}
          >
            {movie.title}
          </Link>
          {meta && <p className="text-xs text-cinema-muted truncate" title={meta}>{meta}</p>}
        </div>
      </article>
    </SpotlightCard>
  );
};

export default MovieCard;
