import React from 'react';
import { ChevronLeft, ChevronRight, Film } from 'lucide-react';
import { Movie } from '../../types/movie';
import { cn } from '../../utils/cn';
import { tmdbImage } from '../../utils/tmdbImage';

export interface HeroControlsProps {
  movies: Movie[];
  activeIndex: number;
  isPaused: boolean;
  cycleKey: number;
  prefersReducedMotion?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (index: number) => void;
}

/** Autoplay progress fill for the active slide's indicator. */
const ProgressFill: React.FC<{ cycleKey: number; isPaused: boolean; reduced: boolean }> = ({
  cycleKey,
  isPaused,
  reduced,
}) => (
  <span
    key={`progress-fill-${cycleKey}`}
    className="absolute inset-0 bg-brand rounded-full origin-left"
    style={{
      animation: reduced ? 'none' : 'progressBarFill 6s linear forwards',
      animationPlayState: isPaused ? 'paused' : 'running',
      transform: reduced ? 'scaleX(1)' : undefined,
    }}
    aria-hidden="true"
  />
);

/**
 * Slide pickers: poster thumbnails bottom-right on md+ (as on streaming services),
 * compact dots on phones.
 */
export const HeroControls: React.FC<HeroControlsProps> = ({
  movies,
  activeIndex,
  isPaused,
  cycleKey,
  prefersReducedMotion = false,
  onPrev,
  onNext,
  onSelect,
}) => {
  const total = movies.length;
  if (total <= 1) return null;

  const arrowClass =
    'flex items-center justify-center w-9 h-9 rounded-full bg-black/40 hover:bg-black/70 text-white/80 hover:text-white border border-white/15 backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';

  return (
    <div className="absolute inset-x-0 bottom-5 z-30 pointer-events-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-center md:justify-end">
        {/* md+: thumbnails */}
        <nav
          aria-label="Chọn phim nổi bật"
          className="hidden md:flex pointer-events-auto items-center gap-2.5"
        >
          <button type="button" onClick={onPrev} aria-label="Phim trước" className={arrowClass}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          {movies.map((movie, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={movie.id}
                type="button"
                onClick={() => onSelect(idx)}
                aria-label={`Xem ${movie.title}`}
                aria-current={isActive ? 'true' : undefined}
                className="group flex flex-col items-center gap-1.5 cursor-pointer focus-visible:outline-none"
              >
                <span
                  className={cn(
                    'block w-12 lg:w-14 aspect-[2/3] rounded-md overflow-hidden border transition-all duration-300 group-focus-visible:ring-2 group-focus-visible:ring-brand',
                    isActive
                      ? 'border-white/80 opacity-100 scale-105 shadow-lg shadow-black/60'
                      : 'border-white/15 opacity-55 group-hover:opacity-90'
                  )}
                >
                  {movie.posterUrl ? (
                    <img src={tmdbImage(movie.posterUrl, 'w92')} alt="" loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center bg-white/5">
                      <Film className="w-4 h-4 text-white/30" />
                    </span>
                  )}
                </span>
                <span className="relative block w-full h-0.5 rounded-full overflow-hidden bg-white/15">
                  {isActive && (
                    <ProgressFill cycleKey={cycleKey} isPaused={isPaused} reduced={prefersReducedMotion} />
                  )}
                </span>
              </button>
            );
          })}
          <button type="button" onClick={onNext} aria-label="Phim tiếp theo" className={arrowClass}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </nav>

        {/* Phones: dots */}
        <nav
          aria-label="Chọn phim nổi bật"
          className="md:hidden pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/10"
        >
          {movies.map((movie, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={movie.id}
                type="button"
                onClick={() => onSelect(idx)}
                aria-label={`Xem ${movie.title}`}
                aria-current={isActive ? 'true' : undefined}
                className="relative py-1 px-0.5 cursor-pointer"
              >
                <span
                  className={cn(
                    'relative block h-1.5 rounded-full overflow-hidden transition-all duration-300',
                    isActive ? 'w-6 bg-white/20' : 'w-1.5 bg-white/35'
                  )}
                >
                  {isActive && (
                    <ProgressFill cycleKey={cycleKey} isPaused={isPaused} reduced={prefersReducedMotion} />
                  )}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

export default HeroControls;
