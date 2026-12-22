import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Building2, Clock, Film, Calendar, Loader2, ArrowRight } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import ErrorState from '../components/ui/ErrorState';
import { getCinemas, getShowtimes } from '../api/catalog';
import { CinemaOut, ShowtimeOut } from '../types/movie';
import { getCinemaDate, formatDayChip, formatDayHeading } from '../utils/showtimes';
import { formatCurrencyVND, formatHallName, formatTime } from '../utils/formatters';
import { useBookingStore } from '../store/bookingStore';

export const CinemasPage: React.FC = () => {
  const navigate = useNavigate();
  const setShowtime = useBookingStore((s) => s.setShowtime);

  const [selectedCinemaId, setSelectedCinemaId] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>('all');

  const {
    data: cinemas = [],
    isLoading: isCinemasLoading,
    isError: isCinemasError,
    refetch: refetchCinemas,
  } = useQuery<CinemaOut[]>({
    queryKey: ['public-cinemas'],
    queryFn: getCinemas,
  });

  const {
    data: showtimes = [],
    isLoading: isShowtimesLoading,
    isError: isShowtimesError,
    refetch: refetchShowtimes,
  } = useQuery<ShowtimeOut[]>({
    queryKey: ['public-showtimes', selectedCinemaId],
    queryFn: () =>
      getShowtimes({
        cinemaId: selectedCinemaId !== 'all' ? selectedCinemaId : undefined,
      }),
  });

  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    showtimes.forEach((st) => dates.add(getCinemaDate(st.start_at)));
    return Array.from(dates).sort();
  }, [showtimes]);

  const effectiveDate = useMemo(() => {
    if (selectedDate !== 'all' && availableDates.includes(selectedDate)) return selectedDate;
    return availableDates[0] || 'all';
  }, [selectedDate, availableDates]);

  const filteredShowtimes = useMemo(() => {
    const now = Date.now();
    return showtimes
      .filter((st) => new Date(st.end_at).getTime() > now)
      .filter((st) => (effectiveDate === 'all' ? true : getCinemaDate(st.start_at) === effectiveDate))
      .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());
  }, [showtimes, effectiveDate]);

  // Group showtimes by cinema -> movie
  const groupedByCinema = useMemo(() => {
    const map = new Map<
      string,
      {
        cinema: CinemaOut;
        movies: {
          movieId: string;
          movieTitle: string;
          slots: ShowtimeOut[];
        }[];
      }
    >();

    const cinemaLookup = new Map(cinemas.map((c) => [c.id, c]));

    filteredShowtimes.forEach((st) => {
      const cinema = cinemaLookup.get(st.cinema_id) || {
        id: st.cinema_id,
        name: st.cinema_name,
        address: 'Hệ thống rạp CineGo',
        status: 'active',
      };
      if (!map.has(st.cinema_id)) {
        map.set(st.cinema_id, { cinema, movies: [] });
      }
      const group = map.get(st.cinema_id)!;
      let movieBucket = group.movies.find((m) => m.movieId === st.movie_id);
      if (!movieBucket) {
        movieBucket = { movieId: st.movie_id, movieTitle: st.movie_title, slots: [] };
        group.movies.push(movieBucket);
      }
      movieBucket.slots.push(st);
    });

    return Array.from(map.values());
  }, [filteredShowtimes, cinemas]);

  const handleBookShowtime = (st: ShowtimeOut) => {
    setShowtime({
      id: st.id,
      movieTitle: st.movie_title,
      cinemaName: st.cinema_name,
      hallName: formatHallName(st.hall_name),
      startAt: st.start_at,
      basePrice: Number(st.base_price),
    });
    navigate(`/showtimes/${st.id}/seats`);
  };

  const isLoading = isCinemasLoading || isShowtimesLoading;
  const isError = isCinemasError || isShowtimesError;

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.9, starOpacity: 0.85 }}
        shootingStars={{ count: 5, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 520, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Hero Header */}
        <section className="rounded-2xl border border-cinema-border bg-gradient-to-br from-cinema-surface/90 via-cinema-card/85 to-brand/10 backdrop-blur-xl p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-brand/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand">
                <Building2 className="h-3.5 w-3.5" />
                CineGo Network
              </span>
              <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Hệ thống rạp & Lịch chiếu
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-cinema-muted">
                Chọn cụm rạp gần bạn để xem lịch chiếu theo ngày, loại phòng IMAX / Standard và đặt ghế trực tiếp.
              </p>
            </div>
            <div className="text-sm text-cinema-muted">
              Đang hoạt động:{' '}
              <strong className="text-white">
                {isCinemasError ? '—' : `${cinemas.length} cụm rạp`}
              </strong>
            </div>
          </div>
        </section>

        {/* Cinema Selector */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCinemaId('all')}
              className={`rounded-full border px-4 py-2 text-xs sm:text-sm font-semibold transition ${
                selectedCinemaId === 'all'
                  ? 'border-brand bg-brand text-white shadow-lg shadow-brand/25'
                  : 'border-cinema-border bg-cinema-surface/80 text-cinema-muted hover:text-white'
              }`}
            >
              Tất cả cụm rạp ({cinemas.length})
            </button>
            {cinemas.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCinemaId(c.id)}
                className={`rounded-full border px-4 py-2 text-xs sm:text-sm font-semibold transition ${
                  selectedCinemaId === c.id
                    ? 'border-brand bg-brand text-white shadow-lg shadow-brand/25'
                    : 'border-cinema-border bg-cinema-surface/80 text-cinema-muted hover:text-white'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {/* Date Chips */}
          {availableDates.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <Calendar className="h-4 w-4 text-accent-gold shrink-0 mr-1" />
              {availableDates.map((d) => {
                const today = getCinemaDate(new Date());
                const chip = formatDayChip(d, today);
                const active = effectiveDate === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDate(d)}
                    className={`shrink-0 rounded-xl border px-3.5 py-2 text-left transition ${
                      active
                        ? 'border-accent-gold bg-accent-gold/15 text-white'
                        : 'border-cinema-border bg-cinema-surface/75 text-cinema-muted hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                      {chip.weekday}
                    </div>
                    <div className="text-xs font-semibold">{chip.day}</div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Showtime Directory */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20 rounded-2xl border border-cinema-border bg-cinema-surface/70">
            <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
            <span className="text-sm text-cinema-muted">Đang tải danh sách rạp và lịch chiếu...</span>
          </div>
        ) : isError ? (
          <ErrorState
            title="Không tải được danh sách rạp và lịch chiếu"
            message="Đã có lỗi khi kết nối máy chủ. Vui lòng thử lại."
            onRetry={() => {
              void refetchCinemas();
              void refetchShowtimes();
            }}
          />
        ) : groupedByCinema.length === 0 ? (
          <div className="rounded-2xl border border-cinema-border bg-cinema-surface/80 p-10 text-center space-y-3">
            <Film className="mx-auto h-10 w-10 text-cinema-subtle" />
            <h2 className="text-lg font-bold text-white">Không có suất chiếu phù hợp</h2>
            <p className="text-sm text-cinema-muted">
              Thử chọn ngày khác hoặc chuyển sang xem tất cả cụm rạp CineGo.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {effectiveDate !== 'all' && (
              <p className="text-sm font-semibold text-cinema-muted">
                Lịch chiếu ngày: <span className="text-white">{formatDayHeading(effectiveDate)}</span>
              </p>
            )}

            {groupedByCinema.map(({ cinema, movies }) => (
              <div
                key={cinema.id}
                className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-cinema-border/70 pb-4">
                  <div>
                    <h2 className="text-xl font-extrabold text-white">{cinema.name}</h2>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-cinema-muted">
                      <MapPin className="h-4 w-4 text-brand shrink-0" />
                      {cinema.address}
                    </p>
                  </div>
                  <span className="self-start whitespace-nowrap shrink-0 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                    Đang mở cửa
                  </span>
                </div>

                <div className="space-y-5">
                  {movies.map((m) => (
                    <div
                      key={m.movieId}
                      className="rounded-xl border border-cinema-border/70 bg-cinema-dark/55 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/movies/${m.movieId}`)}
                          className="text-left text-base font-bold text-white hover:text-brand transition-colors flex items-center gap-2"
                        >
                          <Film className="h-4 w-4 text-brand" />
                          {m.movieTitle}
                          <ArrowRight className="h-3.5 w-3.5 opacity-60" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2.5">
                        {m.slots.map((slot) => {
                          const soldOut = slot.available_seats <= 0;
                          const started = new Date(slot.start_at).getTime() <= Date.now();
                          const disabled = soldOut || started;

                          return (
                            <button
                              key={slot.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => handleBookShowtime(slot)}
                              className={`group rounded-xl border px-3.5 py-2 text-left transition ${
                                disabled
                                  ? 'border-cinema-border/50 bg-cinema-card/30 opacity-50 cursor-not-allowed'
                                  : 'border-cinema-border bg-cinema-cardElevated/70 hover:border-brand hover:bg-brand/15'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <Clock className="h-3.5 w-3.5 text-accent-gold" />
                                <span className="text-sm font-extrabold text-white">
                                  {formatTime(slot.start_at)}
                                </span>
                                <span className="rounded bg-black/35 px-1.5 py-0.5 text-[10px] font-semibold text-cinema-muted">
                                  {formatHallName(slot.hall_name)}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-[11px] text-cinema-muted">
                                <span>{formatCurrencyVND(slot.base_price)}</span>
                                <span>·</span>
                                <span className={soldOut ? 'text-red-400' : 'text-emerald-400'}>
                                  {soldOut ? 'Hết ghế' : `Còn ${slot.available_seats} ghế`}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

export default CinemasPage;
