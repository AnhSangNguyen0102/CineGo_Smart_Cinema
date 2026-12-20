import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Armchair,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Film,
  Hourglass,
  Loader2,
  MapPin,
  Popcorn,
  Receipt,
  ShieldCheck,
  Ticket,
  Trash2,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import ErrorState from '../components/ui/ErrorState';
import { PAYMENT_OPTIONS } from '../components/booking/paymentMethods';
import { seatTypeLabel } from '../components/booking/seatTypes';
import { getSeatMap, SeatItem, SeatMapResponse } from '../api/booking';
import { getShowtimes } from '../api/catalog';
import {
  cancelOrder,
  FoodItem,
  getOrder,
  listFood,
  OrderResponse,
  payOrder,
} from '../api/orders';
import type { ShowtimeOut } from '../types/movie';
import {
  formatCurrencyVND,
  formatHallName,
  formatVietnamDateTime,
  formatVietnamTicketDate,
} from '../utils/formatters';
import {
  computeOrderBreakdown,
  describeOrderActionError,
  generateIdempotencyKey,
  getOrderStatusMeta,
  getPaymentStatusMeta,
  isOrderActionable,
} from '../utils/orders';
import { orderDetailQueryKey } from '../utils/customerCache';
import { useAuthStore } from '../store/authStore';
import { useBookingStore } from '../store/bookingStore';
import { cn } from '../utils/cn';

function getOrderStatusIcon(status: OrderResponse['order_status']) {
  switch (status) {
    case 'confirmed':
      return CheckCircle2;
    case 'pending_payment':
      return Clock;
    case 'expired':
      return Hourglass;
    case 'cancelled':
      return XCircle;
    default:
      return AlertCircle;
  }
}

export const OrderDetailPage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id ?? null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [paymentOptionId, setPaymentOptionId] = useState(PAYMENT_OPTIONS[0].id);
  const [isPaying, setIsPaying] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const actionInFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const activeContextRef = useRef({ orderId, userId });
  activeContextRef.current = { orderId, userId };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    idempotencyKeyRef.current = generateIdempotencyKey();
    setPaymentOptionId(PAYMENT_OPTIONS[0].id);
    setCopiedCode(false);
    setConfirmCancelOpen(false);
    setActionError(null);
    setActionNotice(null);
  }, [orderId, userId]);

  useEffect(() => {
    if (!copiedCode) return;
    const timer = setTimeout(() => setCopiedCode(false), 1800);
    return () => clearTimeout(timer);
  }, [copiedCode]);

  const {
    data: order,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<OrderResponse>({
    queryKey: orderDetailQueryKey(userId, orderId),
    queryFn: () => getOrder(orderId!),
    enabled: Boolean(userId && orderId),
    staleTime: 15 * 1000,
  });

  // Non-blocking enrichment: seat labels, food names, and upcoming showtime metadata.
  const { data: seatMap } = useQuery<SeatMapResponse>({
    queryKey: ['seat-map', order?.showtime_id],
    queryFn: () => getSeatMap(order!.showtime_id),
    enabled: Boolean(order?.showtime_id),
    staleTime: 60 * 1000,
    retry: 0,
  });

  const { data: showtimes = [] } = useQuery<ShowtimeOut[]>({
    queryKey: ['showtimes', 'all'],
    queryFn: () => getShowtimes({}),
    enabled: Boolean(order?.showtime_id),
    staleTime: 60 * 1000,
    retry: 0,
  });

  const { data: foodItems = [] } = useQuery<FoodItem[]>({
    queryKey: ['food-items'],
    queryFn: listFood,
    enabled: Boolean(order && order.items.length > 0),
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });

  const showtime = useMemo(
    () => (order ? showtimes.find((st) => st.id === order.showtime_id) ?? null : null),
    [showtimes, order]
  );

  const resolvedSeats = useMemo<SeatItem[]>(() => {
    if (!order || !seatMap?.seats?.length) return [];
    const byId = new Map(seatMap.seats.map((seat) => [seat.id, seat]));
    return order.seat_ids
      .map((id) => byId.get(id))
      .filter((seat): seat is SeatItem => Boolean(seat))
      .sort((a, b) =>
        a.row_label === b.row_label
          ? a.seat_number - b.seat_number
          : a.row_label.localeCompare(b.row_label)
      );
  }, [order, seatMap]);

  const foodMap = useMemo(
    () => new Map(foodItems.map((item) => [item.id, item])),
    [foodItems]
  );

  const handleCopyCode = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order.order_code);
      setCopiedCode(true);
    } catch {
      setCopiedCode(false);
    }
  };

  const clearMatchingBookingOrder = (processedOrderId: string) => {
    const booking = useBookingStore.getState();
    if (booking.orderId && booking.orderId === processedOrderId) {
      booking.reset();
    }
  };

  const handlePayNow = async () => {
    if (!order || !isOrderActionable(order) || actionInFlightRef.current) return;
    actionInFlightRef.current = true;
    setIsPaying(true);
    setConfirmCancelOpen(false);
    setActionError(null);
    setActionNotice(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }
    const currentKey = idempotencyKeyRef.current;
    const option = PAYMENT_OPTIONS.find((o) => o.id === paymentOptionId) ?? PAYMENT_OPTIONS[0];
    const targetOrderId = order.id;
    const targetRouteOrderId = orderId;
    const targetUserId = userId;

    const isStillCurrent = () =>
      mountedRef.current &&
      activeContextRef.current.orderId === targetRouteOrderId &&
      activeContextRef.current.userId === targetUserId;

    try {
      const res = await payOrder(targetOrderId, {
        idempotency_key: currentKey,
        payment_method: option.method,
        simulated_result: 'succeeded',
      });

      if (res.status === 'succeeded') {
        idempotencyKeyRef.current = generateIdempotencyKey();
        clearMatchingBookingOrder(res.order_id || targetOrderId);
        void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
        void queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
        void queryClient.invalidateQueries({ queryKey: ['order-detail'], refetchType: 'none' });
        if (isStillCurrent()) {
          navigate('/tickets', {
            replace: true,
            state: res.ticket_codes?.length
              ? { newTicketCodes: res.ticket_codes, ownerUserId: targetUserId }
              : undefined,
          });
        }
      } else {
        idempotencyKeyRef.current = generateIdempotencyKey();
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: ['my-orders'] }),
          queryClient.invalidateQueries({ queryKey: ['order-detail'] }),
        ]);
        if (isStillCurrent()) {
          setActionError('Giao dịch không thành công. Vui lòng thử lại hoặc chọn phương thức khác.');
        }
      }
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (typeof status === 'number') {
        // Rotate the idempotency key only for deterministic 4xx rejections.
        // For network errors and 5xx responses, preserve the key so retries remain idempotent.
        if (status >= 400 && status < 500) {
          idempotencyKeyRef.current = generateIdempotencyKey();
        }
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: ['my-orders'] }),
          queryClient.invalidateQueries({ queryKey: ['order-detail'] }),
        ]);
      }
      if (isStillCurrent()) {
        setActionError(describeOrderActionError(err, 'pay'));
      }
    } finally {
      actionInFlightRef.current = false;
      if (mountedRef.current) {
        setIsPaying(false);
      }
    }
  };

  const handleConfirmCancel = async () => {
    if (!order || !isOrderActionable(order) || actionInFlightRef.current) return;
    actionInFlightRef.current = true;
    setIsCancelling(true);
    setActionError(null);
    setActionNotice(null);

    const targetOrderId = order.id;
    const targetRouteOrderId = orderId;
    const targetUserId = userId;
    const targetShowtimeId = order.showtime_id;

    const isStillCurrent = () =>
      mountedRef.current &&
      activeContextRef.current.orderId === targetRouteOrderId &&
      activeContextRef.current.userId === targetUserId;

    try {
      await cancelOrder(targetOrderId);
      clearMatchingBookingOrder(targetOrderId);
      if (isStillCurrent()) {
        setConfirmCancelOpen(false);
        setActionNotice('Đơn hàng đã được hủy và các ghế đang giữ đã được giải phóng.');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['order-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['seat-map', targetShowtimeId] }),
      ]);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (isStillCurrent()) {
        setConfirmCancelOpen(false);
        setActionError(describeOrderActionError(err, 'cancel'));
      }
      if (typeof status === 'number') {
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: ['my-orders'] }),
          queryClient.invalidateQueries({ queryKey: ['order-detail'] }),
        ]);
      }
    } finally {
      actionInFlightRef.current = false;
      if (mountedRef.current) {
        setIsCancelling(false);
      }
    }
  };

  const errorStatus = (error as { response?: { status?: number } })?.response?.status;
  const isNotFound = errorStatus === 404;

  const breakdown = order ? computeOrderBreakdown(order) : null;
  const unresolvedSeatCount = order
    ? Math.max(0, order.seat_ids.length - resolvedSeats.length)
    : 0;
  const actionable = order ? isOrderActionable(order) : false;
  const orderStatusMeta = order ? getOrderStatusMeta(order.order_status) : null;
  const paymentStatusMeta = order ? getPaymentStatusMeta(order.payment_status) : null;
  const StatusIcon = order ? getOrderStatusIcon(order.order_status) : AlertCircle;
  const orderTicketCodes = order?.ticket_codes ?? [];
  const ticketsLinkState =
    orderTicketCodes.length > 0
      ? { ticketCodes: orderTicketCodes, ownerUserId: userId }
      : undefined;
  const movieTitle = showtime?.movie_title || order?.movie_title || null;
  const cinemaName = showtime?.cinema_name || order?.cinema_name || null;
  const hallName = showtime?.hall_name || order?.hall_name || null;
  const showtimeStartAt = showtime?.start_at || order?.showtime_start_at || null;
  const showtimeDate = showtimeStartAt ? formatVietnamTicketDate(showtimeStartAt) : null;
  const venueText = [cinemaName, hallName ? formatHallName(hallName) : null]
    .filter(Boolean)
    .join(' — ');
  const hasShowtimeSummary = Boolean(
    movieTitle || showtimeDate || venueText || showtime?.language
  );

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.9, starOpacity: 0.9 }}
        shootingStars={{ count: 5, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 500, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        {/* Breadcrumb / back link */}
        <div className="mb-6">
          <Link
            to="/orders"
            className="inline-flex items-center gap-2 text-xs font-semibold text-cinema-muted hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại đơn hàng của tôi</span>
          </Link>
        </div>

        {isLoading || !userId ? (
          <div className="rounded-2xl bg-[#101426]/80 border border-white/10 py-20 flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-brand" />
            <p className="text-sm text-cinema-muted">Đang tải chi tiết đơn hàng...</p>
          </div>
        ) : isError || !order || !breakdown || !orderStatusMeta || !paymentStatusMeta ? (
          isNotFound ? (
            <div
              role="alert"
              className="rounded-2xl bg-[#101426]/80 border border-white/15 p-10 text-center max-w-lg mx-auto"
            >
              <AlertCircle className="w-12 h-12 text-brand mx-auto mb-3" />
              <h1 className="text-xl font-extrabold text-white mb-2">Không tìm thấy đơn hàng</h1>
              <p className="text-sm text-cinema-muted mb-6">
                Đơn hàng này không tồn tại hoặc không thuộc tài khoản của bạn.
              </p>
              <Link
                to="/orders"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand hover:bg-brand-600 text-white text-sm font-bold transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Về danh sách đơn hàng
              </Link>
            </div>
          ) : (
            <ErrorState
              title="Không thể tải chi tiết đơn hàng"
              message={describeOrderActionError(error, 'load')}
              retryText="Thử lại"
              onRetry={() => refetch()}
            />
          )
        ) : (
          <>
            {/* Order header */}
            <div className="rounded-2xl bg-[#101426]/80 backdrop-blur-md border border-white/15 p-5 sm:p-6 mb-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-brand block mb-1">
                    Chi tiết đơn hàng
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-mono text-xl sm:text-2xl font-black text-white tracking-wide flex items-center gap-2">
                      <Receipt className="w-5 h-5 text-brand shrink-0" />
                      {order.order_code}
                    </h1>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
                      aria-label="Sao chép mã đơn hàng"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Đã sao chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Sao chép</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-cinema-muted flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Tạo lúc {formatVietnamDateTime(order.created_at)}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full',
                      orderStatusMeta.className
                    )}
                  >
                    <StatusIcon className="w-3.5 h-3.5" />
                    {orderStatusMeta.label}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center text-xs font-semibold px-3 py-1.5 rounded-full',
                      paymentStatusMeta.className
                    )}
                  >
                    {paymentStatusMeta.label}
                  </span>
                </div>
              </div>
            </div>

            {actionNotice && (
              <div
                role="status"
                className="mb-6 p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-sm text-emerald-200 flex items-center gap-2.5"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                <span>{actionNotice}</span>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="mb-6 p-4 rounded-xl bg-red-500/15 border border-red-500/35 text-sm text-red-200 flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-6 items-start">
              {/* Left column: Showtime, Seats, Concessions */}
              <div className="space-y-6">
                {/* Showtime & Seats card */}
                <section className="rounded-2xl bg-[#101426]/80 backdrop-blur-md border border-white/15 p-5 sm:p-6">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-white mb-4">
                    <Film className="w-4 h-4 text-brand" />
                    <span>Suất chiếu & ghế ngồi</span>
                  </h2>

                  {hasShowtimeSummary ? (
                    <div className="mb-4 pb-4 border-b border-white/10 space-y-2">
                      {movieTitle && (
                        <p className="text-lg font-extrabold text-white leading-snug">
                          {movieTitle}
                        </p>
                      )}
                      {(showtimeDate || venueText || showtime?.language) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-cinema-muted">
                          {showtimeDate && (
                            <span className="inline-flex items-center gap-1.5 text-slate-200">
                              <Calendar className="w-3.5 h-3.5 text-cinema-muted" />
                              <strong className="font-semibold">{showtimeDate.time}</strong> ·{' '}
                              {showtimeDate.date}
                            </span>
                          )}
                          {venueText && (
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-cinema-muted" />
                              {venueText}
                            </span>
                          )}
                          {showtime?.language && (
                            <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[11px] text-slate-300">
                              {showtime.language}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : null}

                  <div>
                    <div className="flex items-center justify-between text-xs text-cinema-muted mb-3">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                        <Armchair className="w-4 h-4 text-brand" />
                        Ghế đã chọn ({breakdown.seatCount})
                      </span>
                      <span className="font-bold text-white tabular-nums">
                        {formatCurrencyVND(breakdown.seatsTotal)}
                      </span>
                    </div>

                    {resolvedSeats.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {resolvedSeats.map((seat) => (
                          <div
                            key={seat.id}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/15 text-xs"
                          >
                            <span className="font-black text-white text-sm">
                              {seat.row_label}
                              {seat.seat_number}
                            </span>
                            <span
                              className={cn(
                                'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border',
                                seat.seat_type === 'vip'
                                  ? 'border-amber-400/50 text-amber-300 bg-amber-400/10'
                                  : seat.seat_type === 'couple'
                                    ? 'border-pink-400/50 text-pink-300 bg-pink-400/10'
                                    : 'border-white/20 text-slate-300 bg-white/5'
                              )}
                            >
                              {seatTypeLabel(seat.seat_type)}
                            </span>
                          </div>
                        ))}
                        {unresolvedSeatCount > 0 && (
                          <div className="inline-flex items-center px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-cinema-muted">
                            +{unresolvedSeatCount} ghế khác
                          </div>
                        )}
                      </div>
                    ) : order.seat_labels && order.seat_labels.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {order.seat_labels.map((label) => (
                          <div
                            key={label}
                            className="inline-flex items-center px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/15 text-xs"
                          >
                            <span className="font-black text-white text-sm">{label}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-cinema-muted">
                        Đơn hàng gồm {breakdown.seatCount} ghế ngồi.
                      </p>
                    )}
                  </div>
                </section>

                {/* Food / Concessions card */}
                <section className="rounded-2xl bg-[#101426]/80 backdrop-blur-md border border-white/15 p-5 sm:p-6">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-white mb-4">
                    <Popcorn className="w-4 h-4 text-amber-300" />
                    <span>Bắp nước & Combo</span>
                  </h2>

                  {order.items.length === 0 ? (
                    <p className="text-xs text-cinema-muted">
                      Đơn hàng này không kèm bắp nước.
                    </p>
                  ) : (
                    <ul className="divide-y divide-white/10">
                      {order.items.map((item, idx) => {
                        const food = foodMap.get(item.ref_id);
                        const itemLabel =
                          food?.name?.trim() || item.item_name?.trim() || `Món bắp nước #${idx + 1}`;
                        return (
                          <li
                            key={item.id}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-white truncate">
                                {itemLabel}
                              </p>
                              <p className="text-xs text-cinema-muted tabular-nums">
                                {item.quantity} × {formatCurrencyVND(item.unit_price)}
                              </p>
                            </div>
                            <span className="text-sm font-bold text-white tabular-nums shrink-0">
                              {formatCurrencyVND(item.amount)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              {/* Right column: Payment summary & actions */}
              <aside className="rounded-2xl bg-[#101426]/85 backdrop-blur-md border border-white/15 p-5 sm:p-6 space-y-5">
                <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-white">
                  <CreditCard className="w-4 h-4 text-brand" />
                  <span>Tóm tắt thanh toán</span>
                </h2>

                <dl className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between text-cinema-muted">
                    <dt>Tiền vé ({breakdown.seatCount} ghế)</dt>
                    <dd className="font-semibold text-slate-200 tabular-nums">
                      {formatCurrencyVND(breakdown.seatsTotal)}
                    </dd>
                  </div>

                  {breakdown.foodItemCount > 0 && (
                    <div className="flex items-center justify-between text-cinema-muted">
                      <dt>Bắp nước ({breakdown.foodItemCount} món)</dt>
                      <dd className="font-semibold text-slate-200 tabular-nums">
                        {formatCurrencyVND(breakdown.foodTotal)}
                      </dd>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-cinema-muted pt-2 border-t border-white/10">
                    <dt>Tạm tính</dt>
                    <dd className="font-semibold text-slate-200 tabular-nums">
                      {formatCurrencyVND(order.subtotal)}
                    </dd>
                  </div>

                  {order.discount > 0 && (
                    <div className="flex items-center justify-between text-emerald-300">
                      <dt>Giảm giá</dt>
                      <dd className="font-bold tabular-nums">
                        -{formatCurrencyVND(order.discount)}
                      </dd>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-3 border-t border-white/15">
                    <dt className="font-bold text-white">Tổng thanh toán</dt>
                    <dd className="text-xl font-black text-white tabular-nums">
                      {formatCurrencyVND(order.total)}
                    </dd>
                  </div>
                </dl>

                {/* State-specific actions */}
                {order.payment_status === 'refunded' ? (
                  <div className="pt-2 space-y-3">
                    <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/30 text-xs text-sky-200 leading-relaxed">
                      Đơn hàng này đã được hoàn tiền. Các vé liên quan không còn hiệu lực.
                    </div>
                    <Link
                      to="/"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition-colors"
                    >
                      <span>Đặt vé phim khác</span>
                    </Link>
                  </div>
                ) : order.order_status === 'confirmed' || order.payment_status === 'paid' ? (
                  <div className="pt-2 space-y-3">
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200 flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                      <span>Đơn hàng đã thanh toán thành công và vé điện tử đã được phát hành.</span>
                    </div>
                    <Link
                      to="/tickets"
                      state={ticketsLinkState}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand hover:bg-brand-600 text-white text-sm font-bold shadow-lg shadow-brand/25 transition-colors"
                    >
                      <Ticket className="w-4 h-4" />
                      <span>Xem vé QR của tôi</span>
                    </Link>
                  </div>
                ) : actionable ? (
                  <div className="pt-2 space-y-4">
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200 leading-relaxed">
                      Đơn hàng đang chờ thanh toán. Ghế sẽ tự động được giải phóng nếu hết thời gian giữ chỗ.
                    </div>

                    <div>
                      <p
                        id="order-payment-method-heading"
                        className="text-xs font-bold uppercase tracking-wider text-cinema-muted mb-2"
                      >
                        Chọn phương thức thanh toán
                      </p>
                      <div
                        className="space-y-2"
                        role="radiogroup"
                        aria-labelledby="order-payment-method-heading"
                      >
                        {PAYMENT_OPTIONS.map((option) => {
                          const selected = option.id === paymentOptionId;
                          const isDisabled = isPaying || isCancelling;
                          return (
                            <label
                              key={option.id}
                              className={cn(
                                'w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all focus-within:ring-2 focus-within:ring-brand/60',
                                isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
                                selected
                                  ? 'border-brand bg-brand/10 text-white'
                                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
                              )}
                            >
                              <input
                                type="radio"
                                name="order-payment-method"
                                value={option.id}
                                checked={selected}
                                disabled={isDisabled}
                                onChange={() => setPaymentOptionId(option.id)}
                                className="sr-only"
                              />
                              <span
                                aria-hidden="true"
                                className={cn(
                                  'w-10 h-7 rounded-md flex items-center justify-center text-[10px] font-black shrink-0',
                                  option.tileClass
                                )}
                              >
                                {option.mark || 'THẺ'}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="text-xs font-bold block">{option.name}</span>
                                {option.hint && (
                                  <span className="text-[11px] text-cinema-muted block">
                                    {option.hint}
                                  </span>
                                )}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isPaying || isCancelling}
                      onClick={handlePayNow}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand hover:bg-brand-600 text-white text-sm font-bold shadow-lg shadow-brand/25 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isPaying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang xử lý thanh toán...</span>
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-4 h-4" />
                          <span>Thanh toán ngay</span>
                        </>
                      )}
                    </button>

                    {!confirmCancelOpen ? (
                      <button
                        type="button"
                        disabled={isPaying || isCancelling}
                        onClick={() => setConfirmCancelOpen(true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-red-500/15 border border-white/10 hover:border-red-500/35 text-xs font-semibold text-red-300 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hủy đơn hàng</span>
                      </button>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 space-y-3">
                        <p className="text-xs text-red-200 leading-relaxed">
                          Bạn chắc chắn muốn hủy đơn này? Các ghế đang giữ sẽ được giải phóng ngay lập tức.
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isPaying || isCancelling}
                            onClick={handleConfirmCancel}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {isCancelling ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Đang hủy...</span>
                              </>
                            ) : (
                              <span>Xác nhận hủy</span>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isPaying || isCancelling}
                            onClick={() => setConfirmCancelOpen(false)}
                            className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Giữ lại
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="pt-2 space-y-3">
                    <p className="text-xs text-cinema-muted leading-relaxed">
                      {order.order_status === 'expired'
                        ? 'Đơn hàng đã hết thời gian giữ ghế và tự động đóng.'
                        : 'Đơn hàng này đã bị hủy và không thể thanh toán lại.'}
                    </p>
                    <Link
                      to="/"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition-colors"
                    >
                      <span>Đặt vé phim khác</span>
                    </Link>
                  </div>
                )}
              </aside>
            </div>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default OrderDetailPage;
