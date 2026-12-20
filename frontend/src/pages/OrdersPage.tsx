import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Armchair,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Hourglass,
  MapPin,
  Popcorn,
  Receipt,
  Tag,
  Ticket,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { FoodItem, listFood, listOrders, OrderResponse } from '../api/orders';
import { getShowtimes } from '../api/catalog';
import type { ShowtimeOut } from '../types/movie';
import {
  formatCurrencyVND,
  formatHallName,
  formatVietnamDateTime,
  formatVietnamTicketDate,
} from '../utils/formatters';
import {
  computeOrderBreakdown,
  getOrderStatusMeta,
  getPaymentStatusMeta,
  isOrderActionable,
  OrderStatusFilter,
} from '../utils/orders';
import { myOrdersQueryKey } from '../utils/customerCache';
import { useAuthStore } from '../store/authStore';
import { cn } from '../utils/cn';

const PAGE_SIZE = 20;

const FILTER_TABS: { key: OrderStatusFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending_payment', label: 'Chờ thanh toán' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'cancelled', label: 'Đã hủy' },
  { key: 'expired', label: 'Hết hạn' },
];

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

export const OrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<OrderStatusFilter>('all');

  useEffect(() => {
    setPage(1);
    setFilter('all');
  }, [userId]);

  const {
    data: orders = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery<OrderResponse[]>({
    queryKey: myOrdersQueryKey(userId, page, PAGE_SIZE),
    queryFn: () => listOrders(page, PAGE_SIZE),
    enabled: Boolean(userId),
    staleTime: 30 * 1000,
  });

  // Non-blocking enrichment: resolve upcoming showtime & active food details when available.
  const { data: showtimes = [] } = useQuery<ShowtimeOut[]>({
    queryKey: ['showtimes', 'all'],
    queryFn: () => getShowtimes({}),
    staleTime: 60 * 1000,
    retry: 0,
  });

  const { data: foodItems = [] } = useQuery<FoodItem[]>({
    queryKey: ['food-items'],
    queryFn: listFood,
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });

  const showtimeMap = useMemo(
    () => new Map(showtimes.map((st) => [st.id, st])),
    [showtimes]
  );

  const foodMap = useMemo(
    () => new Map(foodItems.map((item) => [item.id, item])),
    [foodItems]
  );

  const counts = useMemo(() => {
    const map: Record<OrderStatusFilter, number> = {
      all: orders.length,
      pending_payment: 0,
      confirmed: 0,
      cancelled: 0,
      expired: 0,
    };
    for (const order of orders) {
      if (order.order_status in map) {
        map[order.order_status as OrderStatusFilter] += 1;
      }
    }
    return map;
  }, [orders]);

  const visibleOrders = useMemo(() => {
    if (filter === 'all') return orders;
    return orders.filter((order) => order.order_status === filter);
  }, [orders, filter]);

  const showPagination = page > 1 || orders.length === PAGE_SIZE;
  const hasNextPage = orders.length === PAGE_SIZE;

  const goToPage = (nextPage: number) => {
    setPage(Math.max(1, nextPage));
  };

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 1, starOpacity: 1 }}
        shootingStars={{ count: 6, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 520, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        {/* Page header */}
        <div className="relative mb-6">
          <div
            className="absolute -top-8 left-1/2 -translate-x-1/2 w-screen max-w-5xl h-48 sm:h-56 pointer-events-none overflow-hidden z-0 select-none opacity-15 sm:opacity-25"
            aria-hidden="true"
          >
            <img
              src="/hero/film-strip-blur.webp"
              alt=""
              className="w-full h-full object-cover object-center mix-blend-screen hidden sm:block"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-cinema-dark" />
          </div>

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-widest text-brand mb-1.5 block">
                Đơn hàng & thanh toán
              </span>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
                Đơn hàng của tôi
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-cinema-muted">
                Theo dõi lịch sử đặt vé, kiểm tra chi tiết thanh toán và quản lý các đơn đang chờ xử lý.
              </p>
              <div className="w-16 h-1 bg-gradient-to-r from-brand to-rose-400 rounded-full mt-3.5" />
            </div>

            <Link
              to="/tickets"
              className="inline-flex items-center gap-2 self-start sm:self-end px-4 py-2.5 min-h-[42px] rounded-full bg-white/5 hover:bg-white/10 border border-white/15 hover:border-white/30 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <Ticket className="w-4 h-4 text-brand" />
              <span>Vé của tôi</span>
            </Link>
          </div>
        </div>

        {isLoading || !userId ? (
          <div className="space-y-4 animate-pulse" aria-label="Đang tải đơn hàng">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 rounded-2xl bg-cinema-card/50 border border-cinema-border/50"
              />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title="Không thể tải lịch sử đơn hàng"
            message="Đã có lỗi xảy ra khi kết nối tới máy chủ. Vui lòng thử lại."
            retryText="Thử lại"
            onRetry={() => refetch()}
          />
        ) : orders.length === 0 && page === 1 ? (
          <EmptyState
            type="now_showing"
            title="Chưa có đơn hàng nào"
            description="Bạn chưa có giao dịch đặt vé nào. Khám phá phim đang chiếu và đặt vé ngay nhé!"
            actionText="Khám phá phim"
            onAction={() => navigate('/')}
          />
        ) : orders.length === 0 && page > 1 ? (
          <div className="py-16 text-center rounded-2xl bg-[#101426]/60 border border-white/10">
            <Receipt className="w-10 h-10 text-cinema-muted mx-auto mb-3 opacity-60" />
            <p className="text-sm text-cinema-muted">Không còn đơn hàng nào ở trang {page}.</p>
            <button
              type="button"
              onClick={() => goToPage(page - 1)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Quay về trang trước
            </button>
          </div>
        ) : (
          <>
            {/* Status filter tabs */}
            <div
              role="tablist"
              aria-label="Lọc trạng thái đơn hàng"
              className="flex gap-1 border-b border-white/10 mb-3 overflow-x-auto no-scrollbar"
            >
              {FILTER_TABS.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  onClick={() => setFilter(key)}
                  className={cn(
                    'px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer',
                    filter === key
                      ? 'border-brand text-white'
                      : 'border-transparent text-cinema-muted hover:text-white'
                  )}
                >
                  {label}
                  {key !== 'all' && counts[key] > 0 && (
                    <span
                      className={cn(
                        'ml-1.5 inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full text-[11px] font-bold',
                        filter === key ? 'bg-brand text-white' : 'bg-white/10 text-cinema-muted'
                      )}
                    >
                      {counts[key]}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {showPagination ? (
              <p className="mb-5 text-xs text-cinema-muted">
                Bộ lọc và số đếm đang áp dụng cho các đơn hàng trên trang {page}.
              </p>
            ) : (
              <div className="mb-3" />
            )}

            {visibleOrders.length === 0 ? (
              <div className="py-16 text-center text-sm text-cinema-muted rounded-2xl bg-[#101426]/50 border border-white/10">
                <p>
                  {showPagination
                    ? `Không có đơn hàng nào ở trạng thái này trên trang ${page}.`
                    : 'Không có đơn hàng nào ở trạng thái này.'}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className="text-brand font-semibold hover:underline cursor-pointer"
                  >
                    {showPagination ? 'Xem tất cả trên trang này' : 'Xem tất cả đơn hàng'}
                  </button>
                  {hasNextPage && (
                    <button
                      type="button"
                      disabled={isFetching}
                      onClick={() => goToPage(page + 1)}
                      className="text-slate-200 font-semibold hover:text-white hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Kiểm tra trang sau
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className={cn('space-y-4', isFetching && 'opacity-70 transition-opacity')}>
                {visibleOrders.map((order) => {
                  const orderStatusMeta = getOrderStatusMeta(order.order_status);
                  const paymentStatusMeta = getPaymentStatusMeta(order.payment_status);
                  const StatusIcon = getOrderStatusIcon(order.order_status);
                  const actionable = isOrderActionable(order);
                  const isClosed =
                    order.order_status === 'cancelled' || order.order_status === 'expired';
                  const breakdown = computeOrderBreakdown(order);
                  const showtime = showtimeMap.get(order.showtime_id);
                  const movieTitle = showtime?.movie_title || order.movie_title || null;
                  const cinemaName = showtime?.cinema_name || order.cinema_name || null;
                  const hallName = showtime?.hall_name || order.hall_name || null;
                  const showtimeStartAt = showtime?.start_at || order.showtime_start_at || null;
                  const showtimeDate = showtimeStartAt
                    ? formatVietnamTicketDate(showtimeStartAt)
                    : null;
                  const venueText = [cinemaName, hallName ? formatHallName(hallName) : null]
                    .filter(Boolean)
                    .join(' — ');
                  const hasShowtimeSummary = Boolean(movieTitle || showtimeDate || venueText);

                  // Concise food summary that prefers catalog name, then order item_name,
                  // preserving an unmatched count only when neither name is available.
                  const matchedFoodNames: string[] = [];
                  let unmatchedFoodCount = 0;
                  for (const item of order.items) {
                    const matchedName =
                      foodMap.get(item.ref_id)?.name?.trim() || item.item_name?.trim();
                    if (matchedName) {
                      matchedFoodNames.push(`${item.quantity}× ${matchedName}`);
                    } else {
                      unmatchedFoodCount += item.quantity;
                    }
                  }
                  const foodSummary =
                    matchedFoodNames.length === 0
                      ? `${breakdown.foodItemCount} món bắp nước`
                      : unmatchedFoodCount > 0
                        ? `${matchedFoodNames.join(', ')} + ${unmatchedFoodCount} món khác`
                        : matchedFoodNames.join(', ');

                  return (
                    <article
                      key={order.id}
                      aria-label={`Đơn hàng ${order.order_code}`}
                      className={cn(
                        'rounded-2xl bg-[#101426]/80 backdrop-blur-md border p-5 transition-all duration-200',
                        actionable
                          ? 'border-amber-400/40 hover:border-amber-400/65 shadow-[0_0_24px_rgba(245,158,11,0.12)]'
                          : isClosed
                            ? 'border-white/10 opacity-75 hover:opacity-100 hover:border-white/20'
                            : 'border-white/15 hover:border-white/30 shadow-[0_0_24px_rgba(0,0,0,0.25)]'
                      )}
                    >
                      {/* Top row: order code + badges + created time */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-sm font-extrabold text-white tracking-wide">
                            <Receipt className="w-4 h-4 text-brand shrink-0" />
                            {order.order_code}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full',
                              orderStatusMeta.className
                            )}
                          >
                            <StatusIcon className="w-3 h-3" />
                            {orderStatusMeta.label}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full',
                              paymentStatusMeta.className
                            )}
                          >
                            {paymentStatusMeta.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-cinema-muted">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Đặt lúc {formatVietnamDateTime(order.created_at)}</span>
                        </div>
                      </div>

                      {/* Middle content: showtime info (when available) + seats/food chips */}
                      <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="min-w-0 space-y-2">
                          {hasShowtimeSummary ? (
                            <div>
                              <h2 className="text-base sm:text-lg font-extrabold text-white leading-snug flex items-center gap-2">
                                <Film className="w-4 h-4 text-brand shrink-0" />
                                <span className="truncate">
                                  {movieTitle ||
                                    (breakdown.seatCount > 0
                                      ? `Đơn đặt vé xem phim (${breakdown.seatCount} ghế)`
                                      : 'Đơn đặt vé xem phim')}
                                </span>
                              </h2>
                              {(showtimeDate || venueText) && (
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-cinema-muted">
                                  {showtimeDate && (
                                    <span className="inline-flex items-center gap-1 text-slate-200">
                                      <Calendar className="w-3.5 h-3.5 text-cinema-muted" />
                                      <strong className="font-semibold">{showtimeDate.time}</strong> ·{' '}
                                      {showtimeDate.date}
                                    </span>
                                  )}
                                  {venueText && (
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin className="w-3.5 h-3.5 text-cinema-muted" />
                                      {venueText}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <h2 className="text-sm font-bold text-slate-200">
                              {breakdown.seatCount > 0
                                ? `Đơn đặt vé xem phim (${breakdown.seatCount} ghế)`
                                : 'Đơn đặt vé xem phim'}
                            </h2>
                          )}

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {breakdown.seatCount > 0 && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200">
                                <Armchair className="w-3.5 h-3.5 text-brand" />
                                {breakdown.seatCount} ghế
                              </span>
                            )}

                            {breakdown.foodItemCount > 0 && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200">
                                <Popcorn className="w-3.5 h-3.5 text-amber-300" />
                                {foodSummary}
                              </span>
                            )}

                            {order.discount > 0 && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold">
                                <Tag className="w-3 h-3" />
                                Giảm {formatCurrencyVND(order.discount)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Right: total + CTA */}
                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10">
                          <div className="sm:text-right">
                            <span className="text-[11px] uppercase tracking-wider font-semibold text-cinema-muted block">
                              Tổng tiền
                            </span>
                            <div className="flex items-baseline sm:justify-end gap-2">
                              {order.discount > 0 && (
                                <span className="text-xs text-cinema-muted line-through">
                                  {formatCurrencyVND(order.subtotal)}
                                </span>
                              )}
                              <span className="text-lg sm:text-xl font-black text-white tabular-nums">
                                {formatCurrencyVND(order.total)}
                              </span>
                            </div>
                          </div>

                          <Link
                            to={`/orders/${order.id}`}
                            className={cn(
                              'inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-full text-xs font-bold transition-all duration-200 active:scale-95',
                              actionable
                                ? 'bg-brand hover:bg-brand-600 text-white shadow-md shadow-brand/25'
                                : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                            )}
                          >
                            <span>{actionable ? 'Thanh toán / Chi tiết' : 'Xem chi tiết'}</span>
                            <ChevronRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {showPagination && (
              <nav
                aria-label="Phân trang đơn hàng"
                className="mt-8 flex items-center justify-center gap-3"
              >
                <button
                  type="button"
                  disabled={page <= 1 || isFetching}
                  onClick={() => goToPage(page - 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Trang trước
                </button>
                <span className="text-xs font-semibold text-cinema-muted tabular-nums px-2">
                  Trang {page}
                </span>
                <button
                  type="button"
                  disabled={!hasNextPage || isFetching}
                  onClick={() => goToPage(page + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  Trang sau
                  <ChevronRight className="w-4 h-4" />
                </button>
              </nav>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default OrdersPage;
