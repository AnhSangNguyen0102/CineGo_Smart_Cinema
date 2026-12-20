import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Globe, RotateCcw, X } from 'lucide-react';
import { Movie } from '../../types/movie';
import React, { useState } from 'react';
import { ArrowUpDown, Loader2, X } from 'lucide-react';
import { Movie, MovieStatus, formatGenre } from '../../types/movie';
import Tabs, { TabItem } from '../ui/Tabs';
import GenreChip from '../ui/GenreChip';
import MovieCard from './MovieCard';
import EmptyState from '../ui/EmptyState';
import ErrorState from '../ui/ErrorState';
import { MovieCardSkeleton } from '../ui/Skeletons';
import TrailerModal from '../ui/TrailerModal';
import ScrollReveal from '../effects/ScrollReveal';
  
import { useLanguages, useMovies } from '../../hooks/useMovies';
import { useMoviePreview } from '../../hooks/useMoviePreview';
import { useCatalogFilters, SortOption } from '../../hooks/useCatalogFilters';
import { cn } from '../../utils/cn';

export const MovieDiscovery: React.FC = () => {
  const {
    filters,
    setGenre,
    setLanguage,
    setTab,
    setSort,
    setPage,
    clearSearch,
    clearGenre,
    clearLanguage,
    clearAll,
  } = useCatalogFilters();

  const availableLanguages = useLanguages();
import { useGenres, useInfiniteMovies, useMovieCount } from '../../hooks/useMovies';
import { useCatalogFilters, SortOption, SORT_LABELS } from '../../hooks/useCatalogFilters';

/** 5 columns × 3 rows on desktop. */
const PAGE_SIZE = 15;

const GRID_CLASS = 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5';

export const MovieDiscovery: React.FC = () => {
  const { filters, setGenre, setTab, setSort, clearSearch, clearAll } = useCatalogFilters();
  const genres = useGenres();
  const [activeTrailerMovie, setActiveTrailerMovie] = useState<Movie | null>(null);

  // 1. Fetch movies from React Query synced with URL search params
  const { data, isLoading, isError, refetch } = useMovies({
    status: filters.tab,
    q: filters.q,
    genre: filters.genre !== 'All' ? filters.genre : undefined,
    language: filters.language !== 'All' ? filters.language : undefined,
    page: filters.page,
    pageSize: 18,
  });

  const { data, isLoading, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteMovies({
      status: filters.tab,
      q: filters.q,
      genre: genreFilter,
      sort: filters.sort,
      pageSize: PAGE_SIZE,
    });

  // Tab badges count each status under the same search/genre filters.
  const nowShowingCount = useMovieCount({ status: 'now_showing', q: filters.q, genre: genreFilter });
  const comingSoonCount = useMovieCount({ status: 'coming_soon', q: filters.q, genre: genreFilter });

  // Cards unmount without a mouseleave when the list changes, leaving the popup orphaned.
  useEffect(() => {
    dismiss();
  }, [sortedMovies, dismiss]);

  const hasActiveFilters = Boolean(
    filters.q ||
      (filters.genre && filters.genre !== 'All') ||
      (filters.language && filters.language !== 'All') ||
      filters.sort !== 'title-asc'
  );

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

      {/* Discover Toolbar: Glass Sort dropdown & Active Controls */}
      <div className="py-2.5 flex items-center justify-between gap-3 border-b border-white/10">
        <div className="text-xs sm:text-sm text-slate-300">
          {filters.tab === 'now_showing' ? 'Currently playing in theatres' : 'Upcoming blockbuster premieres'}
        </div>

        {/* Sort & Language Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Language Filter */}
          <div className="relative flex items-center">
            <label htmlFor="movie-language" className="sr-only">
              Filter by language
            </label>
            <div className="relative">
              <select
                id="movie-language"
                value={filters.language}
                onChange={(e) => setLanguage(e.target.value)}
                className="appearance-none pl-9 pr-8 py-1.5 min-h-[38px] bg-white/5 border border-white/10 backdrop-blur-sm hover:bg-white/10 rounded-btn text-xs sm:text-sm text-white font-medium [text-shadow:_0_1px_2px_rgba(0,0,0,0.7)] transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand focus:border-white/20"
              >
                <option className="bg-[#0b0e1a] text-white" value="All">
                  All Languages
                </option>
                {availableLanguages.map((lang) => (
                  <option key={lang.code} className="bg-[#0b0e1a] text-white" value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
              <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Sort Select */}
          <div className="relative flex items-center">
            <label htmlFor="movie-sort" className="sr-only">
              Sort movies
            </label>
            <div className="relative">
              <select
                id="movie-sort"
                value={filters.sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="appearance-none pl-9 pr-8 py-1.5 min-h-[38px] bg-white/5 border border-white/10 backdrop-blur-sm hover:bg-white/10 rounded-btn text-xs sm:text-sm text-white font-medium [text-shadow:_0_1px_2px_rgba(0,0,0,0.7)] transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand focus:border-white/20"
              >
                <option className="bg-[#0b0e1a] text-white" value="title-asc">Title (A – Z)</option>
                <option className="bg-[#0b0e1a] text-white" value="title-desc">Title (Z – A)</option>
                <option className="bg-[#0b0e1a] text-white" value="duration-asc">Duration (Shortest)</option>
                <option className="bg-[#0b0e1a] text-white" value="duration-desc">Duration (Longest)</option>
              </select>
              <ArrowUpDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Active Filter Chips & Results Count Notification */}
      <div className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-slate-300 [text-shadow:_0_1px_2px_rgba(0,0,0,0.8)]">
        <div className="flex flex-wrap items-center gap-2">
          {/* Removable Chip for Active Genre Filter */}
          {filters.genre && filters.genre !== 'All' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-white text-xs font-semibold backdrop-blur-md animate-fade-in shadow-sm">
              <span>Genre: <strong className="text-accent-gold">{filters.genre}</strong></span>
              <button
                type="button"
                onClick={clearGenre}
                className="p-0.5 hover:bg-white/20 rounded-full transition-colors cursor-pointer text-slate-300 hover:text-white"
                aria-label={`Remove genre filter ${filters.genre}`}
                title="Remove genre filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          )}

          {/* Removable Chip for Active Language Filter */}
          {filters.language && filters.language !== 'All' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-white text-xs font-semibold backdrop-blur-md animate-fade-in shadow-sm">
              <span>Language: <strong className="text-cyan-300">{filters.language.toUpperCase()}</strong></span>
              <button
                type="button"
                onClick={clearLanguage}
                className="p-0.5 hover:bg-white/20 rounded-full transition-colors cursor-pointer text-slate-300 hover:text-white"
                aria-label={`Remove language filter ${filters.language}`}
                title="Remove language filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          )}

          {/* Removable Chip for Active Search Query */}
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

      {/* Main Content States */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-6 mt-4">
          {Array.from({ length: 12 }).map((_, idx) => (
            <MovieCardSkeleton key={`skeleton-${idx}`} />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          onRetry={() => refetch()}
          message="Failed to load movie catalog from the backend. Click Retry to reload."
        />
      ) : sortedMovies.length === 0 ? (
        filters.q || filters.genre !== 'All' || filters.language !== 'All' ? (
          <EmptyState
            type="search"
            title="No matching movies found"
            description={`We couldn't find any ${filters.tab === 'now_showing' ? 'now showing' : 'upcoming'} movies matching your criteria.`}
            actionText="Clear all filters"
            onAction={clearAll}
          />
        ) : filters.tab === 'now_showing' ? (
          <EmptyState
            type="now_showing"
            onAction={() => setTab('coming_soon')}
          />
        ) : (
          <EmptyState
            type="general"
            title="No upcoming movies scheduled"
            description="Please check back later for exciting upcoming movie releases!"
            onAction={() => setTab('now_showing')}
            actionText="View Now Showing"
          />
        )
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-6 mt-4">
            {sortedMovies.map((movie) => (
              <MovieCard
                key={movie.id}
                movie={movie}
                onPreviewOpen={open}
                onPreviewClose={close}
              />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            onRetry={() => refetch()}
            message="Không tải được danh sách phim. Bấm Thử lại để tải lại."
          />
        ) : movies.length === 0 ? (
          filters.q || genreFilter ? (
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
