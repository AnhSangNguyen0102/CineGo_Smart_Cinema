import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Globe, Loader2, X } from 'lucide-react';
import { Movie, MovieStatus, formatGenre } from '../../types/movie';
import Tabs, { TabItem } from '../ui/Tabs';
import GenreChip from '../ui/GenreChip';
import MovieCard from './MovieCard';
import EmptyState from '../ui/EmptyState';
import ErrorState from '../ui/ErrorState';
import { MovieCardSkeleton } from '../ui/Skeletons';
import TrailerModal from '../ui/TrailerModal';
import ScrollReveal from '../effects/ScrollReveal';
import { useGenres, useInfiniteMovies, useLanguages, useMovieCount } from '../../hooks/useMovies';
import { useCatalogFilters, SortOption, SORT_LABELS } from '../../hooks/useCatalogFilters';

/** 5 columns × 3 rows on desktop. */
const PAGE_SIZE = 15;

const GRID_CLASS = 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5';

export const MovieDiscovery: React.FC = () => {
  const { filters, setGenre, setLanguage, setTab, setSort, clearSearch, clearLanguage, clearAll } =
    useCatalogFilters();
  const genres = useGenres();
  const languages = useLanguages();
  const [activeTrailerMovie, setActiveTrailerMovie] = useState<Movie | null>(null);
  const genreScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const genreFilter = filters.genre !== 'All' ? filters.genre : undefined;
  const languageFilter = filters.language !== 'All' ? filters.language : undefined;

  const updateGenreScrollState = useCallback(() => {
    const el = genreScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateGenreScrollState();
    const el = genreScrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateGenreScrollState, { passive: true });
    window.addEventListener('resize', updateGenreScrollState);
    return () => {
      el.removeEventListener('scroll', updateGenreScrollState);
      window.removeEventListener('resize', updateGenreScrollState);
    };
  }, [genres, filters.q, languageFilter, updateGenreScrollState]);

  const scrollGenres = (delta: number) => {
    genreScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const genreMaskClass =
    canScrollLeft && canScrollRight
      ? '[mask-image:linear-gradient(to_right,transparent,#000_28px,#000_calc(100%-28px),transparent)]'
      : canScrollRight
      ? '[mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)]'
      : canScrollLeft
      ? '[mask-image:linear-gradient(to_right,transparent,#000_28px,#000)]'
      : '';

  const { data, isLoading, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteMovies({
      status: filters.tab,
      q: filters.q,
      genre: genreFilter,
      language: languageFilter,
      sort: filters.sort,
      pageSize: PAGE_SIZE,
    });

  // Tab badges count each status under the same search/genre/language filters.
  const countFilters = { q: filters.q, genre: genreFilter, language: languageFilter };
  const nowShowingCount = useMovieCount({ status: 'now_showing', ...countFilters });
  const comingSoonCount = useMovieCount({ status: 'coming_soon', ...countFilters });

  const movies = data?.pages.flatMap((page) => page.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;
  const remaining = Math.max(total - movies.length, 0);

  const tabs: TabItem[] = [
    { id: 'now_showing', label: 'Đang chiếu', count: nowShowingCount.data },
    { id: 'coming_soon', label: 'Sắp chiếu', count: comingSoonCount.data },
  ];

  return (
    <section
      id="discover"
      className="scroll-mt-[var(--nav-h,4rem)] relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 select-none"
    >
      {/* Row 1: title + status tabs with counts */}
      <ScrollReveal distance={16} duration={500}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-2 md:gap-6 border-b border-white/10">
          <h2 className="pb-2 md:pb-3 text-2xl sm:text-3xl font-extrabold text-white tracking-tight [text-shadow:_0_2px_8px_rgba(0,0,0,0.8)]">
            Khám phá phim
          </h2>
          <Tabs
            tabs={tabs}
            activeTab={filters.tab}
            onChange={(tabId) => setTab(tabId as MovieStatus)}
            className="border-b-0"
          />
        </div>
      </ScrollReveal>

      {/* Row 2: scrollable genre chips + sort */}
      <div className="mt-4 flex items-center gap-2 sm:gap-3">
        <div className="relative flex-1 min-w-0 flex items-center gap-1.5">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollGenres(-260)}
              aria-label="Cuộn thể loại sang trái"
              className="shrink-0 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-cinema-surface/90 text-white hover:border-brand hover:bg-white/10 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div
            ref={genreScrollRef}
            className={`flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar py-1 pr-2 ${genreMaskClass}`}
            role="group"
            aria-label="Lọc theo thể loại"
          >
          {filters.q && (
            <span className="shrink-0 inline-flex items-center gap-1.5 pl-3 pr-1.5 min-h-[36px] rounded-full bg-white/10 border border-white/20 text-white text-sm font-medium">
              <span className="max-w-[160px] truncate">“{filters.q}”</span>
              <button
                type="button"
                onClick={clearSearch}
                className="p-1 hover:bg-white/20 rounded-full transition-colors cursor-pointer text-slate-300 hover:text-white"
                aria-label={`Xoá tìm kiếm "${filters.q}"`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          )}
          {languageFilter && (
            <span className="shrink-0 inline-flex items-center gap-1.5 pl-3 pr-1.5 min-h-[36px] rounded-full bg-white/10 border border-white/20 text-white text-sm font-medium">
              <span>{languages.find((l) => l.code === languageFilter)?.label ?? languageFilter.toUpperCase()}</span>
              <button
                type="button"
                onClick={clearLanguage}
                className="p-1 hover:bg-white/20 rounded-full transition-colors cursor-pointer text-slate-300 hover:text-white"
                aria-label="Xoá bộ lọc ngôn ngữ"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          )}
          {['All', ...genres].map((genre) => {
            const isSelected = (filters.genre || 'All') === genre;
            return (
              <GenreChip
                key={genre}
                genre={genre}
                label={genre === 'All' ? 'Tất cả' : formatGenre(genre) ?? genre}
                isSelected={isSelected}
                onClick={(g) => setGenre(isSelected && g !== 'All' ? 'All' : g)}
                className="shrink-0 min-h-[36px] py-1.5"
              />
            );
          })}
          </div>
          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollGenres(260)}
              aria-label="Cuộn thể loại sang phải"
              className="shrink-0 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-cinema-surface/90 text-white hover:border-brand hover:bg-white/10 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {languages.length > 1 && (
          <div className="relative shrink-0">
            <label htmlFor="movie-language" className="sr-only">
              Lọc theo ngôn ngữ
            </label>
            <select
              id="movie-language"
              value={filters.language}
              onChange={(e) => setLanguage(e.target.value)}
              title="Ngôn ngữ"
              className="appearance-none w-9 sm:w-auto pl-9 pr-0 sm:pr-4 min-h-[36px] bg-white/5 border border-white/10 hover:bg-white/10 rounded-full text-sm text-transparent sm:text-white font-medium transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand"
            >
              <option className="bg-[#0b0e1a] text-white" value="All">
                Mọi ngôn ngữ
              </option>
              {languages.map((lang) => (
                <option key={lang.code} className="bg-[#0b0e1a] text-white" value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
            <Globe className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>
        )}

        <div className="relative shrink-0">
          <label htmlFor="movie-sort" className="sr-only">
            Sắp xếp phim
          </label>
          <select
            id="movie-sort"
            value={filters.sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            title={SORT_LABELS[filters.sort]}
            // Icon-only on phones so the genre chips keep the row; the full label from sm up.
            className="appearance-none w-9 sm:w-auto pl-9 pr-0 sm:pr-4 min-h-[36px] bg-white/5 border border-white/10 hover:bg-white/10 rounded-full text-sm text-transparent sm:text-white font-medium transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
              <option key={key} className="bg-[#0b0e1a] text-white" value={key}>
                {SORT_LABELS[key]}
              </option>
            ))}
          </select>
          <ArrowUpDown className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {/* Results */}
      <div id={`tabpanel-${filters.tab}`} role="tabpanel" aria-labelledby={`tab-${filters.tab}`} className="mt-6">
        {isLoading ? (
          <div className={GRID_CLASS}>
            {Array.from({ length: PAGE_SIZE }).map((_, idx) => (
              <MovieCardSkeleton key={`skeleton-${idx}`} />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            onRetry={() => {
              refetch();
              nowShowingCount.refetch();
              comingSoonCount.refetch();
            }}
            message="Không tải được danh sách phim. Bấm Thử lại để tải lại."
          />
        ) : movies.length === 0 ? (
          filters.q || genreFilter || languageFilter ? (
            <EmptyState
              type="search"
              description={`Không có phim ${filters.tab === 'now_showing' ? 'đang chiếu' : 'sắp chiếu'} nào khớp với bộ lọc của bạn.`}
              onAction={clearAll}
            />
          ) : filters.tab === 'now_showing' ? (
            <EmptyState type="now_showing" onAction={() => setTab('coming_soon')} />
          ) : (
            <EmptyState
              type="general"
              title="Chưa có phim sắp chiếu"
              description="Danh sách phim sắp chiếu đang được cập nhật, bạn quay lại sau nhé."
              onAction={() => setTab('now_showing')}
              actionText="Xem phim đang chiếu"
            />
          )
        ) : (
          <>
            <div className={GRID_CLASS}>
              {movies.map((movie) => (
                <MovieCard key={movie.id} movie={movie} onWatchTrailer={setActiveTrailerMovie} />
              ))}
            </div>

            <div className="mt-10 flex flex-col items-center gap-2">
              {hasNextPage ? (
                <button
                  type="button"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  className="inline-flex items-center gap-2 px-6 min-h-[44px] rounded-full bg-white/5 hover:bg-white/10 border border-white/15 hover:border-white/30 text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                >
                  {isFetchingNextPage && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Xem thêm phim</span>
                  <span className="text-cinema-muted font-medium">({remaining})</span>
                </button>
              ) : (
                total > PAGE_SIZE && (
                  <p className="text-xs text-cinema-muted">Đã hiển thị tất cả {total} phim</p>
                )
              )}
            </div>
          </>
        )}
      </div>

      {activeTrailerMovie && (
        <TrailerModal
          isOpen={Boolean(activeTrailerMovie)}
          onClose={() => setActiveTrailerMovie(null)}
          videoTitle={activeTrailerMovie.title}
          embedUrl={activeTrailerMovie.trailerEmbedUrl}
        />
      )}
    </section>
  );
};

export default MovieDiscovery;
