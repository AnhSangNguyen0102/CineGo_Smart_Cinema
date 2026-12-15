import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Film, Play, Ticket, Info, Star, CalendarDays } from 'lucide-react';
import { Movie, getWidescreenImageCandidates } from '../../types/movie';
import { formatReleaseDay } from '../../utils/formatters';
import StatusBadge from '../ui/StatusBadge';
import AgeRatingBadge from '../ui/AgeRatingBadge';

export interface HeroSlideProps {
  movie: Movie;
  index: number;
  total: number;
  isActive: boolean;
  isOutgoing: boolean;
  direction: 'next' | 'prev';
  isTransitioning: boolean;
  isFirstSlide: boolean;
  prefersReducedMotion: boolean;
  onWatchTrailer?: (movie: Movie, triggerEl: HTMLElement) => void;
}

// YouTube answers a missing maxres frame with a 120px placeholder instead of an error.
const MIN_BACKDROP_WIDTH = 640;

export const HeroSlide: React.FC<HeroSlideProps> = ({
  movie,
  index,
  total,
  isActive,
  isOutgoing,
  direction,
  isTransitioning,
  isFirstSlide,
  prefersReducedMotion,
  onWatchTrailer,
}) => {
  const candidates = useMemo(() => getWidescreenImageCandidates(movie), [movie]);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [posterError, setPosterError] = useState(false);

  const backdropSrc = candidates[candidateIndex] ?? null;
  const hasPoster = Boolean(movie.posterUrl) && !posterError;
  const isNowShowing = movie.status === 'now_showing';
  const releaseDay = formatReleaseDay(movie.releaseDate);
  const isVisible = isActive || isOutgoing;

  const skipBackdrop = () => setCandidateIndex((i) => i + 1);

  const getBgAnimationStyle = (): React.CSSProperties => {
    if (prefersReducedMotion) {
      return { opacity: isActive ? 1 : 0, transition: 'opacity 300ms ease-out' };
    }
    if (isActive && isTransitioning) {
      return {
        animation: `${direction === 'next' ? 'slideInNextBg' : 'slideInPrevBg'} 1100ms cubic-bezier(0.22, 0.8, 0.24, 1) forwards`,
        willChange: 'transform, opacity',
      };
    }
    if (isOutgoing && isTransitioning) {
      return {
        animation: `${direction === 'next' ? 'slideOutNextBg' : 'slideOutPrevBg'} 1100ms cubic-bezier(0.22, 0.8, 0.24, 1) forwards`,
        willChange: 'transform, opacity',
      };
    }
    return { opacity: isActive ? 1 : 0, transform: 'translateX(0)' };
  };

  const getTextAnimation = (delayMs: number): React.CSSProperties => {
    if (prefersReducedMotion) {
      return { opacity: isActive ? 1 : 0, transition: 'opacity 300ms ease-out' };
    }
    if (isOutgoing && isTransitioning) {
      return { animation: 'heroTextFadeOut 300ms ease-out forwards', willChange: 'opacity' };
    }
    if (isActive && isTransitioning) {
      return {
        animation: `heroContentSlideUp 450ms cubic-bezier(0.22, 0.8, 0.24, 1) ${delayMs}ms both`,
        willChange: 'transform, opacity',
      };
    }
    return { opacity: isActive ? 1 : 0 };
  };

  const separator = <span className="text-white/40 select-none" aria-hidden="true">·</span>;

  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={`${index + 1} / ${total}`}
      aria-hidden={!isActive}
      className="absolute inset-0 w-full h-full select-none pointer-events-none"
      style={{ visibility: isVisible ? 'visible' : 'hidden' }}
    >
      {/* LAYER A: full-bleed widescreen backdrop */}
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none bg-[#070913]"
        style={{ zIndex: isActive ? 2 : isOutgoing ? 1 : 0 }}
      >
        <div className="absolute inset-0 w-full h-full" style={getBgAnimationStyle()}>
          {backdropSrc ? (
            <img
              key={backdropSrc}
              src={backdropSrc}
              alt=""
              loading={isFirstSlide ? 'eager' : 'lazy'}
              fetchPriority={isFirstSlide ? 'high' : 'auto'}
              onError={skipBackdrop}
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth < MIN_BACKDROP_WIDTH) skipBackdrop();
              }}
              className="w-full h-full object-cover object-[center_25%]"
              style={{ animation: prefersReducedMotion ? 'none' : 'kenBurns 8s ease-out forwards' }}
            />
          ) : hasPoster ? (
            // No widescreen image: a blurred, enlarged poster keeps the slide's colours.
            <img
              src={movie.posterUrl!}
              alt=""
              loading={isFirstSlide ? 'eager' : 'lazy'}
              onError={() => setPosterError(true)}
              className="w-full h-full object-cover object-center scale-[1.4] blur-2xl brightness-[0.5]"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-tr from-[#070913] via-[#12162A] to-[#0A0D1B] flex items-center justify-center">
              <Film className="w-24 h-24 text-white/10" />
            </div>
          )}

          {/* Dark → transparent from the left, so the text block always reads */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to right, rgba(7,9,19,0.96) 0%, rgba(7,9,19,0.82) 28%, rgba(7,9,19,0.35) 55%, transparent 80%)',
            }}
          />
          {/* Dark → transparent from the bottom, blending into the page */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, #070913 0%, rgba(7,9,19,0.85) 14%, rgba(7,9,19,0.2) 45%, transparent 65%)',
            }}
          />
          {/* Soft top fade under the navbar */}
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(to bottom, rgba(7,9,19,0.7) 0%, transparent 22%)' }}
          />
        </div>
      </div>

      {/* LAYER B: content, anchored bottom-left like a film title card */}
      <div
        className="relative max-w-7xl mx-auto w-full h-full px-4 sm:px-6 lg:px-8 flex items-end"
        style={{
          paddingTop: 'calc(var(--nav-h, 4rem) + 0.5rem)',
          paddingBottom: '5.5rem',
          zIndex: isActive ? 20 : isOutgoing ? 10 : 0,
          pointerEvents: isActive ? 'auto' : 'none',
        }}
      >
        <div className="max-w-2xl w-full text-left">
          <div className="flex items-center gap-2 mb-3" style={getTextAnimation(180)}>
            <StatusBadge status={movie.status} size="md" />
            {!isNowShowing && releaseDay && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-white backdrop-blur-md">
                <CalendarDays className="w-3.5 h-3.5" />
                Khởi chiếu {releaseDay}
              </span>
            )}
          </div>

          <h1
            aria-live={isActive ? 'polite' : 'off'}
            className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tight line-clamp-2 leading-[1.08] mb-3 [text-shadow:_0_2px_12px_rgba(0,0,0,0.9)]"
            style={getTextAnimation(240)}
          >
            {movie.title}
          </h1>

          {/* Metadata: age · rating · genre · duration · language */}
          <div
            className="flex flex-wrap items-center gap-2 sm:gap-2.5 mb-4 text-xs sm:text-sm font-semibold text-slate-200 [text-shadow:_0_1px_4px_rgba(0,0,0,0.8)]"
            style={getTextAnimation(300)}
          >
            {movie.ageRating && <AgeRatingBadge rating={movie.ageRating} size="md" />}
            {typeof movie.rating === 'number' && (
              <span
                className="inline-flex items-center gap-1 text-accent-gold"
                aria-label={`Điểm khán giả ${movie.rating.toFixed(1)} trên 10`}
              >
                <Star className="w-4 h-4 fill-accent-gold" />
                {movie.rating.toFixed(1)}
                <span className="text-white/50 font-medium">/10</span>
              </span>
            )}
            {movie.genreLabel && (
              <>
                {(movie.ageRating || typeof movie.rating === 'number') && separator}
                <span>{movie.genreLabel}</span>
              </>
            )}
            {movie.durationMinutes > 0 && (
              <>
                {separator}
                <span className="text-slate-300">{movie.durationFormatted}</span>
              </>
            )}
            {movie.language && (
              <>
                {separator}
                <span className="text-slate-300">{movie.languageLabel}</span>
              </>
            )}
          </div>

          {movie.description && (
            <p
              className="text-sm md:text-base text-slate-300 line-clamp-3 leading-relaxed mb-6 max-w-xl [text-shadow:_0_1px_3px_rgba(0,0,0,0.8)]"
              style={getTextAnimation(360)}
            >
              {movie.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3" style={getTextAnimation(420)}>
            <Link
              to={isNowShowing ? `/movies/${movie.id}#showtimes` : `/movies/${movie.id}`}
              className="inline-flex items-center justify-center gap-2 px-6 sm:px-7 py-3 min-h-[44px] rounded-full bg-brand hover:bg-brand-600 text-white font-bold text-sm shadow-lg shadow-brand/30 hover:shadow-brand/50 hover:scale-[1.02] active:scale-95 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {isNowShowing ? (
                <>
                  <Ticket className="w-4 h-4" />
                  <span>Đặt vé ngay</span>
                </>
              ) : (
                <>
                  <Info className="w-4 h-4" />
                  <span>Xem chi tiết</span>
                </>
              )}
            </Link>

            {movie.trailerUrl && (
              <button
                type="button"
                onClick={(e) => onWatchTrailer?.(movie, e.currentTarget)}
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 border border-white/25 backdrop-blur-md text-white font-semibold text-sm transition-all duration-200 hover:scale-[1.02] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Xem trailer</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeroSlide;
