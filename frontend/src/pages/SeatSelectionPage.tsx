import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Sparkles, AlertCircle, Loader2, Calendar, Timer } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import ErrorState from '../components/ui/ErrorState';
import BookingStepper from '../components/booking/BookingStepper';
import CinemaScreen from '../components/booking/CinemaScreen';
import SeatButton, { SeatVisualState } from '../components/booking/SeatButton';
import { SEAT_TYPE_ORDER, seatTypeLabel, summarizeSeats } from '../components/booking/seatTypes';
import {
  getSeatMap,
  createSocketTicket,
  smartSeat,
  holdSeats,
  releaseHold,
  SeatItem,
  SmartSeatResponse,
} from '../api/booking';
import { useBookingStore, SelectedSeat } from '../store/bookingStore';
import { formatGenre, formatLanguage } from '../types/movie';
import { formatCurrencyVND, formatDate, formatHallName, formatTime } from '../utils/formatters';
import { cn } from '../utils/cn';

function getWebSocketUrl(showtimeId: string, ticket: string): string {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
  const url = new URL(apiUrl);
  const protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const basePath = url.pathname.replace(/\/+$/, '');
  return `${protocol}//${url.host}${basePath}/showtimes/${showtimeId}/live-seats?ticket=${encodeURIComponent(ticket)}`;
}

export const SeatSelectionPage: React.FC = () => {
  const { showtimeId } = useParams<{ showtimeId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    showtime,
    selectedSeats,
    holdIds,
    toggleSeat,
    setShowtime,
    setSelectedSeats,
    setHolds,
  } = useBookingStore();

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isHolding, setIsHolding] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);

  // Release previous holds only on entry to a seat route, never when new holds arrive.
  useEffect(() => {
    const booking = useBookingStore.getState();
    const sameShowtime = booking.showtime?.id === showtimeId;
    if (!sameShowtime) {
      booking.reset();
    } else if (booking.holdIds.length) {
      booking.clearHolds();
    }
    if (booking.holdIds.length) {
      Promise.allSettled(booking.holdIds.map((id) => releaseHold(id))).then(() => {
        if (sameShowtime) queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });
      });
    }
  }, [showtimeId, queryClient]);

  // Smart seat dialog state
  const [isSmartSeatOpen, setIsSmartSeatOpen] = useState(false);
  const [smartCount, setSmartCount] = useState(2);
  const [smartTogether, setSmartTogether] = useState(true);
  const [smartZone, setSmartZone] = useState<'front' | 'middle' | 'back' | null>('middle');
  const [smartLoading, setSmartLoading] = useState(false);
  const [smartResult, setSmartResult] = useState<SmartSeatResponse | null>(null);
  const [activeRecommendationIndex, setActiveRecommendationIndex] = useState(0);

  // WebSocket state
  const [socketConnected, setSocketConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const backoffRef = useRef<number>(1000);
  const isUnmountedRef = useRef<boolean>(false);

  // 1. Fetch seat map via TanStack Query
  const {
    data: seatMapData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['seat-map', showtimeId],
    queryFn: () => {
      if (!showtimeId) throw new Error('Showtime ID is required');
      return getSeatMap(showtimeId);
    },
    enabled: Boolean(showtimeId),
    staleTime: 10 * 1000,
  });

  // Direct links bypass ShowtimePicker. setShowtime clears seats and holds,
  // so never call it again for the same showtime on live seat-map refreshes.
  const summary = seatMapData?.showtime_id === showtimeId ? seatMapData?.showtime : undefined;
  const hasShowtime = !!showtimeId && showtime?.id === showtimeId;
  useEffect(() => {
    if (!showtimeId || hasShowtime || !summary) return;
    setShowtime({
      id: showtimeId,
      movieTitle: summary.movie_title,
      cinemaName: summary.cinema_name,
      hallName: formatHallName(summary.hall_name),
      startAt: summary.start_at,
      basePrice: Number(summary.base_price),
      ageRating: summary.age_rating,
      posterUrl: summary.poster_url,
      durationMinutes: summary.duration_minutes,
      genreLabel: formatGenre(summary.genre),
      language: summary.language ? formatLanguage(summary.language) : null,
    });
  }, [showtimeId, hasShowtime, summary, setShowtime]);

  // Group and sort seats by row_label and seat_number
  const seatGrid = useMemo(() => {
    if (!seatMapData?.seats) return [];
    const rowsMap = new Map<string, SeatItem[]>();

    seatMapData.seats.forEach((seat) => {
      const list = rowsMap.get(seat.row_label) || [];
      list.push(seat);
      rowsMap.set(seat.row_label, list);
    });

    // Sort rows alphabetically (A, B, C, ...)
    const sortedRowLabels = Array.from(rowsMap.keys()).sort((a, b) => a.localeCompare(b));

    return sortedRowLabels.map((rowLabel) => {
      const seats = rowsMap.get(rowLabel)!;
      // Sort seats by seat_number
      seats.sort((a, b) => a.seat_number - b.seat_number);
      return {
        rowLabel,
        seats,
      };
    });
  }, [seatMapData?.seats]);

  // Lookup map for fast access
  const seatById = useMemo(() => {
    const map = new Map<string, SeatItem>();
    seatMapData?.seats?.forEach((s) => map.set(s.id, s));
    return map;
  }, [seatMapData?.seats]);

  // Cheapest price of each seat type present in this hall, in display order (for the legend)
  const seatTypePrices = useMemo(() => {
    const prices = new Map<string, number>();
    seatMapData?.seats?.forEach((s) => {
      const current = prices.get(s.seat_type);
      if (current === undefined || s.price < current) prices.set(s.seat_type, s.price);
    });
    const rank = (t: string) => {
      const i = (SEAT_TYPE_ORDER as readonly string[]).indexOf(t);
      return i === -1 ? SEAT_TYPE_ORDER.length : i;
    };
    return [...prices.entries()].sort(([a], [b]) => rank(a) - rank(b));
  }, [seatMapData?.seats]);

  // Total price of currently selected seats
  const totalPrice = useMemo(() => {
    return selectedSeats.reduce((sum, s) => sum + s.price, 0);
  }, [selectedSeats]);

  // Helper to trigger toast
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // 2. Setup WebSocket for live seat updates
  useEffect(() => {
    if (!showtimeId) return;
    isUnmountedRef.current = false;

    const connectWebSocket = async () => {
      if (isUnmountedRef.current) return;

      try {
        // Step 1: Request one-use socket ticket (valid for 30s)
        const { ticket } = await createSocketTicket();
        if (isUnmountedRef.current) return;

        const wsUrl = getWebSocketUrl(showtimeId, ticket);
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isUnmountedRef.current) {
            ws.close();
            return;
          }
          setSocketConnected(true);
          backoffRef.current = 1000; // Reset backoff on success
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.event === 'seat_status_changed' && Array.isArray(data.seat_ids)) {
              // Invalidate seat map query to fetch latest statuses
              queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });

              // Check if any currently selected seats were claimed
              const changedSeatIds: string[] = data.seat_ids;
              const currentSelected = useBookingStore.getState().selectedSeats;
              const removedLabels: string[] = [];
              const stillValidSeats = currentSelected.filter((s) => {
                if (changedSeatIds.includes(s.id)) {
                  removedLabels.push(s.label);
                  return false;
                }
                return true;
              });

              if (removedLabels.length > 0) {
                useBookingStore.getState().setSelectedSeats(stillValidSeats);
                showToast(
                  `Ghế ${removedLabels.join(', ')} vừa được người khác giữ hoặc mua và đã được gỡ khỏi danh sách của bạn.`
                );
              }
            }
          } catch (err) {
            console.error('Failed to parse WebSocket message:', err);
          }
        };

        ws.onclose = () => {
          setSocketConnected(false);
          wsRef.current = null;
          if (!isUnmountedRef.current) {
            // Reconnect with exponential backoff (max 10s)
            const delay = backoffRef.current;
            backoffRef.current = Math.min(backoffRef.current * 1.5, 10000);
            reconnectTimeoutRef.current = setTimeout(connectWebSocket, delay);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch (err) {
        if (!isUnmountedRef.current) {
          const delay = backoffRef.current;
          backoffRef.current = Math.min(backoffRef.current * 1.5, 10000);
          reconnectTimeoutRef.current = setTimeout(connectWebSocket, delay);
        }
      }
    };

    connectWebSocket();

    return () => {
      isUnmountedRef.current = true;
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [showtimeId, queryClient, showToast]);

  // Check if any selected seat became sold/held on seatMapData change
  useEffect(() => {
    if (isHolding || (holdIds && holdIds.length > 0)) return;
    if (!seatMapData?.seats || selectedSeats.length === 0) return;
    const unavailable: string[] = [];
    const valid: SelectedSeat[] = [];

    selectedSeats.forEach((seat) => {
      const current = seatById.get(seat.id);
      if (!current || current.status !== 'available') {
        unavailable.push(seat.label);
      } else {
        valid.push(seat);
      }
    });

    if (unavailable.length > 0) {
      setSelectedSeats(valid);
      showToast(`Ghế ${unavailable.join(', ')} không còn trống và đã được tự động bỏ chọn.`);
    }
  }, [seatMapData, seatById, selectedSeats, setSelectedSeats, showToast, isHolding, holdIds]);

  // Handle seat click
  const handleSeatClick = (seat: SeatItem) => {
    if (seat.status !== 'available') return;

    const isSelected = selectedSeats.some((s) => s.id === seat.id);
    if (!isSelected && selectedSeats.length >= 8) {
      showToast('Bạn chỉ có thể chọn tối đa 8 ghế cho mỗi đơn đặt.');
      return;
    }

    setHoldError(null);
    toggleSeat({
      id: seat.id,
      label: `${seat.row_label}${seat.seat_number}`,
      price: seat.price,
      seat_type: seat.seat_type,
    });
  };

  // Quick pick: number of people whose request is in flight (null when idle)
  const [quickPickCount, setQuickPickCount] = useState<number | null>(null);

  // Handle Smart Seat request (from the dialog, or a quick-pick count from the header)
  const handleRequestSmartSeat = async (quickCount?: number) => {
    if (!showtimeId) return;
    const isQuick = quickCount !== undefined;
    if (isQuick) setQuickPickCount(quickCount);
    else setSmartLoading(true);
    setSmartResult(null);
    setHoldError(null);

    try {
      const res = await smartSeat(
        showtimeId,
        isQuick
          ? { count: quickCount, together: true, preferred_zone: 'middle' }
          : { count: smartCount, together: smartTogether, preferred_zone: smartZone }
      );

      setSmartResult(res);
      setActiveRecommendationIndex(0);

      if (res.recommendations.length > 0) {
        applyRecommendation(res.recommendations[0]);
      } else {
        showToast('Không tìm thấy nhóm ghế phù hợp với yêu cầu của bạn.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Không thể lấy gợi ý ghế lúc này.');
    } finally {
      setSmartLoading(false);
      setQuickPickCount(null);
    }
  };

  const applyRecommendation = (seatIds: string[]) => {
    const newSeats: SelectedSeat[] = [];
    for (const id of seatIds) {
      const seat = seatById.get(id);
      if (seat && seat.status === 'available') {
        newSeats.push({
          id: seat.id,
          label: `${seat.row_label}${seat.seat_number}`,
          price: seat.price,
          seat_type: seat.seat_type,
        });
      }
    }
    setSelectedSeats(newSeats);
  };

  // Handle Proceed / Hold Seats
  const handleProceed = async () => {
    if (!showtimeId || !hasShowtime || selectedSeats.length === 0) return;
    setIsHolding(true);
    setHoldError(null);

    try {
      const seatIds = selectedSeats.map((s) => s.id);
      const res = await holdSeats(showtimeId, seatIds);

      // 1. setHolds(hold_ids, expires_at)
      setHolds(res.hold_ids, res.expires_at);

      // 2. setSelectedSeats(đúng các ghế vừa giữ, giá lấy từ seat map hiện tại)
      const heldSeatIds = res.seat_ids && res.seat_ids.length > 0 ? res.seat_ids : seatIds;
      const updatedSeats: SelectedSeat[] = heldSeatIds.map((seatId) => {
        const seat = seatById.get(seatId);
        if (seat) {
          return {
            id: seat.id,
            label: `${seat.row_label}${seat.seat_number}`,
            price: seat.price,
            seat_type: seat.seat_type,
          };
        }
        const existing = selectedSeats.find((s) => s.id === seatId);
        return (
          existing || {
            id: seatId,
            label: seatId,
            price: 0,
            seat_type: 'standard',
          }
        );
      });
      setSelectedSeats(updatedSeats);

      // 3. navigate('/checkout')
      navigate('/checkout');
    } catch (err: any) {
      const msg =
        err?.message?.includes('already held') || err?.message?.includes('already been sold')
          ? 'Một hoặc nhiều ghế đã bị người khác giữ hoặc mua trước. Vui lòng chọn ghế khác.'
          : err?.message || 'Không thể giữ ghế. Vui lòng thử lại.';

      setHoldError(msg);
      refetch();
    } finally {
      setIsHolding(false);
    }
  };

  const metaChips = [
    showtime?.ageRating,
    showtime?.durationMinutes ? `${showtime.durationMinutes} phút` : null,
    showtime?.genreLabel,
  ].filter(Boolean);
  const holdMinutes = seatMapData?.hold_expires_in_minutes;

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.9, starOpacity: 0.8 }}
        shootingStars={{ count: 4, angle: 32 }}
        cursorGlow={{ redOpacity: 0.07, indigoOpacity: 0.06, size: 480, easing: 0.08 }}
      />

      <Navbar />
      <BookingStepper current={2} />

      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full flex flex-col">
        {/* Showtime summary card */}
        <section className="mb-6 rounded-2xl bg-[#0b0f24]/80 backdrop-blur-xl border border-white/10 shadow-xl shadow-black/40 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
          <div className="flex items-start gap-4 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-semibold text-slate-200 border border-white/10 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Quay lại</span>
              <span className="sr-only sm:hidden">Quay lại</span>
            </button>

            <div className="min-w-0 sm:border-l sm:border-white/10 sm:pl-4">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  {showtime?.movieTitle || 'Chọn ghế xem phim'}
                </h1>
                {metaChips.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md border border-white/15 bg-white/5 text-[11px] text-cinema-muted">
                    {metaChips.join(' • ')}
                  </span>
                )}
              </div>
              {showtime && (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-cinema-muted">
                  <span className="text-slate-200">
                    {showtime.cinemaName} — {formatHallName(showtime.hallName)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatDate(showtime.startAt)} • <span className="font-bold text-white">{formatTime(showtime.startAt)}</span>
                  </span>
                  {showtime.language && <span>{showtime.language}</span>}
                </p>
              )}
              {holdMinutes ? (
                <p className="mt-2 text-xs text-cinema-muted">
                  <Timer className="inline w-3.5 h-3.5 mr-1.5 -mt-0.5 text-accent-gold" />
                  Ghế được giữ <span className="font-bold text-accent-gold">{holdMinutes} phút</span> sau khi bấm
                  Tiếp tục
                </p>
              ) : null}
            </div>
          </div>

          {/* Quick pick + live status */}
          <div className="shrink-0 lg:border-l lg:border-white/10 lg:pl-6 flex flex-col gap-2.5">
            <p className="flex items-center gap-1.5 text-sm font-bold text-white">
              <Sparkles className="w-4 h-4 text-accent-gold" />
              Gợi ý ghế nhanh
            </p>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3].map((count) => (
                <button
                  key={count}
                  type="button"
                  disabled={quickPickCount !== null || !hasShowtime || isLoading}
                  onClick={() => handleRequestSmartSeat(count)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {quickPickCount === count && <Loader2 className="w-3 h-3 animate-spin" />}
                  {count} người
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsSmartSeatOpen(true)}
                disabled={!hasShowtime || isLoading}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                Nhóm…
              </button>
            </div>
            <p className="flex items-center gap-2 text-xs text-cinema-muted">
              <span
                className={cn(
                  'w-2 h-2 rounded-full',
                  socketConnected ? 'bg-emerald-500 shadow-[0_0_8px_#10b981] animate-pulse' : 'bg-amber-500'
                )}
              />
              <span className={socketConnected ? 'text-emerald-400' : undefined}>
                {socketConnected ? 'Đồng bộ ghế trực tiếp' : 'Đang kết nối lại...'}
              </span>
            </p>
          </div>
        </section>

        {/* Toast Warning */}
        {toastMessage && (
          <div
            role="status"
            className="mb-4 p-3 rounded-btn bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs sm:text-sm flex items-start gap-2.5 animate-fade-in"
          >
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1 font-medium">{toastMessage}</div>
          </div>
        )}

        {/* Hold error message */}
        {holdError && (
          <div
            role="alert"
            className="mb-4 p-3.5 rounded-btn bg-red-500/15 border border-red-500/30 text-red-200 text-xs sm:text-sm flex items-start gap-2.5 animate-fade-in"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1 font-medium">{holdError}</div>
          </div>
        )}

        {/* Main Seat Map Area */}
        {isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[360px] gap-3">
            <Loader2 className="w-8 h-8 text-brand animate-spin" />
            <p className="text-sm text-cinema-muted">Đang tải sơ đồ ghế...</p>
          </div>
        ) : isError || (!hasShowtime && !summary) ? (
          <div className="flex-1 flex items-center justify-center min-h-[360px]">
            <ErrorState
              title="Không thể tải sơ đồ ghế"
              message={isError
                ? 'Đã có lỗi xảy ra khi kết nối tới máy chủ. Vui lòng thử lại.'
                : 'Thiếu thông tin suất chiếu. Vui lòng tải lại hoặc chọn suất từ trang phim.'}
              retryText="Tải lại"
              onRetry={() => refetch()}
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center">
            <CinemaScreen />

            {/* Scrollable seat grid */}
            <div className="w-full overflow-x-auto no-scrollbar pb-4 pt-2">
              <div className="w-fit mx-auto px-2 flex flex-col gap-2.5 sm:gap-3">
                {seatGrid.map(({ rowLabel, seats }) => (
                  <div key={rowLabel} className="flex items-center gap-2 sm:gap-4">
                    <span className="w-4 text-center text-xs font-bold text-cinema-muted select-none">{rowLabel}</span>
                    <div className="flex-1 flex items-center justify-center gap-1 sm:gap-2">
                      {seats.map((seat) => {
                        const isSelected = selectedSeats.some((s) => s.id === seat.id);
                        const state: SeatVisualState = isSelected ? 'selected' : seat.status;
                        return (
                          <SeatButton
                            key={seat.id}
                            label={`${seat.row_label}${seat.seat_number}`}
                            seatNumber={seat.seat_number}
                            seatType={seat.seat_type}
                            price={seat.price}
                            state={state}
                            onClick={() => handleSeatClick(seat)}
                          />
                        );
                      })}
                    </div>
                    <span className="hidden sm:block w-4 text-center text-xs font-bold text-cinema-muted select-none">
                      {rowLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Legend */}
            <ul className="w-full max-w-3xl mx-auto mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-cinema-muted">
              {seatTypePrices.map(([type, price]) => (
                <li key={type} className="flex items-center gap-2">
                  <span
                    className={cn(
                      'h-3.5 rounded-t-[5px] rounded-b-sm border',
                      type === 'couple' ? 'w-6' : 'w-3.5',
                      type === 'vip' && 'bg-amber-400 border-amber-200/60',
                      type === 'couple' && 'bg-pink-500 border-pink-300/60',
                      type === 'accessible' && 'bg-sky-500/80 border-sky-300/40',
                      type !== 'vip' && type !== 'couple' && type !== 'accessible' && 'bg-slate-500 border-slate-300/40'
                    )}
                  />
                  <span>
                    {seatTypeLabel(type)} ({formatCurrencyVND(price)})
                  </span>
                </li>
              ))}
              <li className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-t-[5px] rounded-b-sm bg-emerald-500 border border-emerald-200" />
                <span>Đang chọn</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-t-[5px] rounded-b-sm bg-orange-500/60 border border-orange-300/40" />
                <span>Đang giữ</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-t-[5px] rounded-b-sm bg-slate-800 border border-slate-700" />
                <span>Đã bán</span>
              </li>
            </ul>
          </div>
        )}

        {/* Sticky booking summary bar */}
        <div className="sticky bottom-4 z-20 mt-8 w-full max-w-4xl mx-auto">
          <div className="p-4 sm:px-6 rounded-2xl bg-[#0b0f24]/90 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/80 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto] sm:flex sm:items-center gap-3 sm:gap-6">
              <div className="min-w-0">
                <p className="text-[11px] uppercase font-bold tracking-wider text-cinema-muted">Ghế đã chọn</p>
                {selectedSeats.length > 0 ? (
                  <p className="mt-0.5 text-sm font-bold text-white truncate" title={summarizeSeats(selectedSeats)}>
                    {summarizeSeats(selectedSeats)}{' '}
                    <span className="font-medium text-cinema-muted">• {selectedSeats.length} ghế</span>
                  </p>
                ) : (
                  <p className="mt-0.5 text-sm text-slate-400">Chọn ghế trên sơ đồ (tối đa 8)</p>
                )}
              </div>
              <div className="sm:border-l sm:border-white/10 sm:pl-6 text-right sm:text-left">
                <p className="text-[11px] text-cinema-muted">Tạm tính</p>
                <p className="text-lg sm:text-xl font-extrabold text-accent-gold tabular-nums">
                  {formatCurrencyVND(totalPrice)}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!hasShowtime || selectedSeats.length === 0 || isHolding}
              onClick={handleProceed}
              className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-xl bg-brand hover:bg-brand-600 text-white font-bold text-sm uppercase tracking-wide shadow-lg shadow-brand/30 hover:shadow-brand/50 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isHolding ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang giữ ghế...</span>
                </>
              ) : (
                <>
                  <span>Tiếp tục{selectedSeats.length > 0 ? ` (Đặt ${selectedSeats.length} vé)` : ''}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Smart Seat Modal */}
        {isSmartSeatOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
          >
            <div className="relative w-full max-w-md rounded-card bg-[#070a1f] border border-white/20 p-6 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-accent-gold" />
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    Gợi ý vị trí ghế tối ưu (Smart Seat)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSmartSeatOpen(false)}
                  className="p-1 rounded-full text-cinema-muted hover:text-white hover:bg-white/10"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4 text-xs sm:text-sm">
                {/* Seat Count Picker (1-8) */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-cinema-muted mb-2">
                    Số lượng ghế ({smartCount})
                  </label>
                  <div className="grid grid-cols-8 gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setSmartCount(count)}
                        className={cn(
                          'py-2 rounded-btn font-bold text-xs transition-colors cursor-pointer',
                          smartCount === count
                            ? 'bg-brand text-white shadow-md shadow-brand/40'
                            : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                        )}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sit Together Toggle */}
                <div className="flex items-center justify-between p-3 rounded-btn bg-white/5 border border-white/10">
                  <div>
                    <p className="font-semibold text-white">Ngồi liền kề nhau</p>
                    <p className="text-[11px] text-cinema-muted">Ưu tiên cụm ghế liền nhau trong 1 hàng</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={smartTogether}
                    onChange={(e) => setSmartTogether(e.target.checked)}
                    className="w-4 h-4 accent-brand cursor-pointer"
                  />
                </div>

                {/* Preferred Zone */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-cinema-muted mb-2">
                    Khu vực ưu tiên
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { id: null, label: 'Tùy chọn' },
                      { id: 'front', label: 'Gần' },
                      { id: 'middle', label: 'Trung tâm' },
                      { id: 'back', label: 'Phía sau' },
                    ].map((zone) => (
                      <button
                        key={zone.label}
                        type="button"
                        onClick={() => setSmartZone(zone.id as any)}
                        className={cn(
                          'py-2 px-1 text-center rounded-btn font-semibold text-xs transition-colors cursor-pointer',
                          smartZone === zone.id
                            ? 'bg-brand text-white'
                            : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                        )}
                      >
                        {zone.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Submit button */}
                <button
                  type="button"
                  disabled={smartLoading}
                  onClick={() => handleRequestSmartSeat()}
                  className="w-full py-3 rounded-btn bg-brand hover:bg-brand-600 text-white font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand/30"
                >
                  {smartLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tìm ghế...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Tìm cụm ghế tốt nhất</span>
                    </>
                  )}
                </button>

                {/* Recommendations Switcher if multiple plans found */}
                {smartResult && smartResult.recommendations.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-white/10 space-y-2">
                    <p className="text-xs font-bold text-green-300">
                      ✓ Đã tìm thấy {smartResult.recommendations.length} phương án:
                    </p>
                    <div className="flex gap-2">
                      {smartResult.recommendations.map((plan, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setActiveRecommendationIndex(idx);
                            applyRecommendation(plan);
                          }}
                          className={cn(
                            'flex-1 py-1.5 px-2 rounded-btn text-xs font-semibold transition-colors cursor-pointer',
                            activeRecommendationIndex === idx
                              ? 'bg-green-500/20 border border-green-500 text-green-300'
                              : 'bg-white/5 border border-white/10 text-cinema-muted hover:text-white'
                          )}
                        >
                          Phương án {idx + 1}
                        </button>
                      ))}
                    </div>
                    {!smartResult.seats_together && (
                      <p className="text-[11px] text-amber-300">
                        * Không còn đủ ghế liền kề nhau, hệ thống đã gợi ý các ghế gần nhau nhất.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default SeatSelectionPage;
