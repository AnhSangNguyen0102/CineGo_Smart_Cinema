import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Ticket } from 'lucide-react';
import { Movie, formatLanguage } from '../../types/movie';
import { useCinemas, useShowtimes } from '../../hooks/useMovies';
import { useBookingStore } from '../../store/bookingStore';
import { useCinemaStore } from '../../store/cinemaStore';
import { releaseHold } from '../../api/booking';
import { formatCurrencyVND, formatHallName } from '../../utils/formatters';
import {
  ShowtimeOption,
  formatDayChip,
  formatDayHeading,
  getCinemaDate,
  groupShowtimesByDay,
} from '../../utils/showtimes';
import { cn } from '../../utils/cn';
import EmptyState from '../ui/EmptyState';
import ErrorState from '../ui/ErrorState';
import ScrollReveal from '../effects/ScrollReveal';

interface ShowtimePickerProps {
  movie: Movie;
}

function getOptionCaption({ showtime, state }: ShowtimeOption): string {
  if (state === 'started') return 'Đã bắt đầu';
  if (state === 'sold_out') return 'Hết vé';
  return `${formatHallName(showtime.hall_name)} · còn ${showtime.available_seats} ghế`;
}

export const ShowtimePicker: React.FC<ShowtimePickerProps> = ({ movie }) => {
  const navigate = useNavigate();
  const { data: showtimes, isLoading, isError, refetch } = useShowtimes(movie.id);
  const { data: cinemas = [] } = useCinemas();
  const { cinemaId: preferredCinemaId, setCinemaId } = useCinemaStore();

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedCinemaId, setSelectedCinemaId] = useState<string>('all');
  const [selectedShowtimeId, setSelectedShowtimeId] = useState<string | null>(null);

  const days = useMemo(() => groupShowtimesByDay(showtimes ?? []), [showtimes]);
  const activeDay = days.find((day) => day.date === selectedDate) ?? days[0];

  const visibleCinemas = useMemo(() => {
    if (!activeDay) return [];
    if (selectedCinemaId === 'all') return activeDay.cinemas;
    const filtered = activeDay.cinemas.filter((c) => c.cinemaId === selectedCinemaId);
    return filtered.length > 0 ? filtered : activeDay.cinemas;
  }, [activeDay, selectedCinemaId]);

  // Derived on every refetch, so a showtime that just sold out can't stay selected.
  const selection = visibleCinemas
    .flatMap((cinema) => cinema.options.map((option) => ({ cinema, option })))
    .find(
      ({ option }) => option.showtime.id === selectedShowtimeId && option.state === 'available'
    );

  const today = getCinemaDate(new Date());

  // The cinema picked in the navbar narrows the list; "all cinemas" shows every one.
  const preferredCinema = cinemas.find((c) => c.id === preferredCinemaId) ?? null;
  const visibleCinemas = activeDay
    ? activeDay.cinemas.filter((c) => !preferredCinema || c.cinemaId === preferredCinema.id)
    : [];

  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
    setSelectedCinemaId('all');
    setSelectedShowtimeId(null);
  };

  const handleSelectShowtime = (showtimeId: string) => {
    setSelectedShowtimeId(showtimeId === selectedShowtimeId ? null : showtimeId);
  };

  const handleBookTickets = () => {
    if (!selection) return;
    const showtime = selection.option.showtime;
    const currentStore = useBookingStore.getState();

    // Khi chọn suất chiếu MỚI (khác showtime.id trong store), reset toàn bộ store
    // để không lẫn ghế/giá của lần đặt trước
    if (currentStore.showtime?.id !== showtime.id) {
      if (currentStore.holdIds && currentStore.holdIds.length > 0) {
        Promise.allSettled(currentStore.holdIds.map((id) => releaseHold(id)));
      }
      currentStore.reset();
    }

    useBookingStore.getState().setShowtime({
      id: showtime.id,
      movieTitle: movie.title,
      cinemaName: selection.cinema.cinemaName,
      hallName: formatHallName(showtime.hall_name),
      startAt: showtime.start_at,
      basePrice: Number(showtime.base_price),
      ageRating: movie.ageRating,
      posterUrl: movie.posterUrl,
      durationMinutes: movie.durationMinutes,
      genreLabel: movie.genreLabel,
      language: showtime.language ? formatLanguage(showtime.language) : null,
    });
    navigate(`/showtimes/${showtime.id}/seats`);
  };

  return (
    <section
      id="showtimes"
      className="scroll-mt-[var(--nav-h,4rem)] relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14"
    >
      {/* Section Header, matching the Discover section */}
      <ScrollReveal distance={16} duration={500}>
        <div className="mb-5">
          <span className="text-xs font-bold uppercase tracking-widest text-brand mb-1 block">
            Lịch chiếu CineGo
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight [text-shadow:_0_2px_8px_rgba(0,0,0,0.8)]">
            Suất chiếu
          </h2>
          {activeDay && (
            <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
              {formatDayHeading(activeDay.date)} · Giá vé từ{' '}
              <span className="font-semibold text-accent-gold">
                {formatCurrencyVND(activeDay.minPrice)}
              </span>
            </p>
          )}
        </div>
      </ScrollReveal>

      {isLoading ? (
        <div className="flex gap-2.5 animate-pulse" aria-label="Đang tải suất chiếu">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={`day-${idx}`} className="h-[58px] w-[84px] rounded-xl bg-white/10" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Không tải được suất chiếu"
          message="Đã có lỗi khi kết nối máy chủ. Vui lòng thử lại."
          retryText="Thử lại"
          onRetry={() => refetch()}
        />
      ) : !activeDay ? (
        <EmptyState
          type="now_showing"
          title="Chưa có suất chiếu"
          description={
            movie.status === 'coming_soon'
              ? 'Suất chiếu của phim này sẽ được công bố sớm.'
              : 'Hiện chưa có suất chiếu sắp tới cho phim này.'
          }
        />
      ) : (
        <>
          {/* Date Selector */}
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-4 border-b border-white/10">
            {days.map((day) => {
              const label = formatDayChip(day.date, today);
              const isSelected = day.date === activeDay.date;

              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => handleSelectDate(day.date)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex flex-col items-center shrink-0 min-w-[84px] px-4 py-2 rounded-xl border transition-all duration-200 cursor-pointer',
                    isSelected
                      ? 'bg-brand border-brand text-white shadow-lg shadow-brand/30'
                      : 'bg-white/5 border-white/10 backdrop-blur-sm text-slate-200 hover:bg-white/10 hover:border-white/20 hover:text-white'
                  )}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                    {label.weekday}
                  </span>
                  <span className="text-sm font-bold">{label.day}</span>
                </button>
              );
            })}
          </div>

          {/* Cinema Filter Pills (UC-04) */}
          {activeDay.cinemas.length > 1 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCinemaId('all');
                  setSelectedShowtimeId(null);
                }}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer',
                  selectedCinemaId === 'all'
                    ? 'bg-white/15 border-white/30 text-white'
                    : 'bg-white/5 border-white/10 text-cinema-muted hover:text-white hover:bg-white/10'
                )}
              >
                All Cinemas ({activeDay.cinemas.length})
              </button>
              {activeDay.cinemas.map((c) => (
                <button
                  key={c.cinemaId}
                  type="button"
                  onClick={() => {
                    setSelectedCinemaId(c.cinemaId);
                    setSelectedShowtimeId(null);
                  }}
                  className={cn(
                    'px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer',
                    selectedCinemaId === c.cinemaId
                      ? 'bg-brand/20 border-brand text-white'
                      : 'bg-white/5 border-white/10 text-cinema-muted hover:text-white hover:bg-white/10'
                  )}
                >
                  {c.cinemaName}
                </button>
              ))}
            </div>
          )}

          {/* One Card per Cinema */}
          <div className="mt-6 flex flex-col gap-4">
            {visibleCinemas.length === 0 && (
              <p className="rounded-card bg-cinema-card/70 border border-cinema-border/80 p-5 text-sm text-slate-300">
                Rạp bạn chọn không có suất chiếu phim này trong ngày. Hãy chọn ngày khác hoặc xem tất cả rạp.
              </p>
            )}
            {visibleCinemas.map((cinema) => {
              const address = cinemas.find((c) => c.id === cinema.cinemaId)?.address;

              return (
                <div
                  key={cinema.cinemaId}
                  className="rounded-card bg-cinema-card/70 border border-cinema-border/80 backdrop-blur-md p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 mb-4">
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-white">{cinema.cinemaName}</h3>
                      {address && (
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-cinema-muted">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{address}</span>
                        </p>
                      )}
                    </div>
                    {cinema.languages.map((language) => (
                      <span
                        key={language}
                        className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-[11px] font-bold uppercase tracking-wider text-slate-300"
                      >
                        {language}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {cinema.options.map((option) => {
                      const isSelected = option.showtime.id === selection?.option.showtime.id;
                      const isAvailable = option.state === 'available';

                      return (
                        <div key={option.showtime.id} className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSelectShowtime(option.showtime.id)}
                            disabled={!isAvailable}
                            aria-pressed={isSelected}
                            className={cn(
                              'min-w-[96px] px-4 py-2.5 rounded-btn border text-sm font-bold transition-all duration-200',
                              isSelected
                                ? 'bg-brand border-brand text-white shadow-lg shadow-brand/30 cursor-pointer'
                                : 'bg-white/5 border-white/10 text-white',
                              !isSelected && isAvailable &&
                                'cursor-pointer hover:border-white/25 hover:bg-white/10',
                              !isAvailable &&
                                'opacity-40 cursor-not-allowed line-through decoration-white/40'
                            )}
                          >
                            {option.time}
                          </button>
                          <span className="w-min min-w-full text-[11px] leading-4 text-cinema-muted">
                            {getOptionCaption(option)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Booking Bar: follows the page once a showtime is picked */}
          <div className={cn('mt-6', selection && 'sticky bottom-4 z-20')}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 sm:p-4 rounded-2xl bg-[#070a1f]/85 backdrop-blur-xl border border-white/10 shadow-2xl shadow-black/60">
              <div className="min-w-0 px-1">
                {selection ? (
                  <>
                    <p className="text-sm sm:text-base font-bold text-white truncate">
                      {selection.option.time} · {selection.cinema.cinemaName}
                    </p>
                    <p className="text-xs text-cinema-muted truncate">
                      {formatDayHeading(activeDay.date)} · {formatHallName(selection.option.showtime.hall_name)} ·{' '}
                      {formatCurrencyVND(selection.option.showtime.base_price)}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-slate-300">Chọn một suất chiếu để đặt ghế</p>
                )}
              </div>

              <button
                type="button"
                disabled={!selection}
                onClick={handleBookTickets}
                className="inline-flex items-center justify-center gap-2 shrink-0 px-6 py-3 min-h-[44px] rounded-full bg-brand text-white font-bold text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-brand/30 transition-all duration-200 enabled:cursor-pointer enabled:hover:bg-brand-600 enabled:hover:shadow-brand/50 disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed"
              >
                <Ticket className="w-4 h-4" />
                <span>Đặt vé</span>
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

export default ShowtimePicker;
