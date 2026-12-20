import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQueries } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Ticket,
  Receipt,
  Calendar,
  MapPin,
  QrCode,
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  Film,
  Hourglass,
  Loader2,
  PartyPopper,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { seatTypeLabel } from '../components/booking/seatTypes';
import TicketDetailModal from '../components/tickets/TicketDetailModal';
import { getMyTickets, getTicketDetail, TicketItem } from '../api/tickets';
import {
  formatHallName,
  formatVietnamDateTime,
  formatVietnamTicketDate,
} from '../utils/formatters';
import { describeUpcoming, isTicketHistory, shortTicketCode } from '../utils/tickets';
import { myTicketsQueryKey, ticketDetailQueryKey } from '../utils/customerCache';
import { useAuthStore } from '../store/authStore';
import { cn } from '../utils/cn';
import { tmdbImage } from '../utils/tmdbImage';

type TicketTab = 'upcoming' | 'history' | 'all';

export interface TicketsLocationState {
  ticketCodes?: string[];
  newTicketCodes?: string[];
  ownerUserId?: string | null;
}

/**
 * Badge for a ticket. Upcoming issued tickets are green; anything in the past is grey so an old
 * ticket can never be mistaken for a valid one at the gate.
 */
const getStatusBadge = (ticket: TicketItem, now: Date) => {
  const grey = 'bg-slate-500/20 text-slate-300 border border-slate-500/30';
  switch (ticket.status) {
    case 'issued':
      return isTicketHistory(ticket, now)
        ? { label: 'Hết hạn', className: grey, icon: Hourglass }
        : {
            label: 'Đã phát hành',
            className: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
            icon: Ticket,
          };
    case 'checked_in':
      return { label: 'Đã sử dụng', className: grey, icon: CheckCircle2 };
    case 'expired':
      return { label: 'Hết hạn', className: grey, icon: Hourglass };
    case 'cancelled':
      return { label: 'Đã hủy', className: grey, icon: X };
    default:
      return { label: ticket.status, className: grey, icon: AlertCircle };
  }
};

const TICKETS_PAGE_SIZE = 50;

const TAB_LABELS: Record<TicketTab, string> = {
  upcoming: 'Sắp chiếu',
  history: 'Lịch sử',
  all: 'Tất cả',
};

export const TicketsPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [searchParams] = useSearchParams();
  const locationState = (location.state as TicketsLocationState | null) ?? null;
  const [paramsOwnerUserId, setParamsOwnerUserId] = useState<string | null>(userId);
  const [selectedTicket, setSelectedTicket] = useState<{
    code: string;
    userId: string | null;
  } | null>(null);
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);
  const [tab, setTab] = useState<TicketTab | null>(null);
  const autoOpenedKeyRef = useRef<string | null>(null);
  const clearedStateKeyRef = useRef<string | null>(null);

  const selectedTicketCode =
    selectedTicket && selectedTicket.userId === userId ? selectedTicket.code : null;
  const selectTicket = (code: string | null) =>
    setSelectedTicket(code ? { code, userId } : null);

  // Close open ticket detail modal and clear ticket handoff state/params whenever the account changes.
  useEffect(() => {
    if (paramsOwnerUserId === userId) return;
    clearedStateKeyRef.current = location.key;
    setParamsOwnerUserId(userId);
    setSelectedTicket(null);
    setTab(null);
    setIsBannerDismissed(false);
    autoOpenedKeyRef.current = null;
    const hasUrlParams =
      searchParams.has('tickets') || searchParams.has('ticket') || searchParams.has('new');
    const hasStateHandoff = Boolean(
      locationState?.ticketCodes?.length || locationState?.newTicketCodes?.length
    );
    if (hasUrlParams || hasStateHandoff) {
      const next = new URLSearchParams(searchParams);
      next.delete('tickets');
      next.delete('ticket');
      next.delete('new');
      const nextSearch = next.toString();
      navigate(
        { pathname: location.pathname, search: nextSearch ? `?${nextSearch}` : '' },
        { replace: true, state: null }
      );
    }
  }, [
    userId,
    paramsOwnerUserId,
    searchParams,
    location.key,
    location.pathname,
    locationState,
    navigate,
  ]);

  const isSameAccountParams = paramsOwnerUserId === userId;
  const isValidLocationState = Boolean(
    isSameAccountParams &&
      locationState &&
      clearedStateKeyRef.current !== location.key &&
      (!locationState.ownerUserId || locationState.ownerUserId === userId)
  );

  const newParam = isSameAccountParams ? searchParams.get('new') || '' : '';
  const stateNewTicketCodes = isValidLocationState ? locationState?.newTicketCodes : undefined;
  const newTicketCodes = useMemo(() => {
    const codes = new Set<string>();
    if (newParam) {
      for (const raw of newParam.split(',')) {
        const code = raw.trim();
        if (code) codes.add(code);
      }
    }
    if (Array.isArray(stateNewTicketCodes)) {
      for (const raw of stateNewTicketCodes) {
        const code = typeof raw === 'string' ? raw.trim() : '';
        if (code) codes.add(code);
      }
    }
    return codes;
  }, [newParam, stateNewTicketCodes]);

  const stateRequestedCodes = isValidLocationState ? locationState?.ticketCodes : undefined;
  const requestedTicketCodes = useMemo(() => {
    if (!Array.isArray(stateRequestedCodes) || stateRequestedCodes.length === 0) return [];
    const seen = new Set<string>();
    const codes: string[] = [];
    for (const raw of stateRequestedCodes) {
      const code = typeof raw === 'string' ? raw.trim() : '';
      if (code && !seen.has(code)) {
        seen.add(code);
        codes.push(code);
      }
    }
    return codes;
  }, [stateRequestedCodes]);

  const requestedTicketCodesKey = requestedTicketCodes.join(',');
  useEffect(() => {
    if (!isSameAccountParams) return;
    if (requestedTicketCodes.length === 0) {
      autoOpenedKeyRef.current = null;
      return;
    }
    const openKey = `${userId ?? 'anon'}:${location.key}:${requestedTicketCodesKey}`;
    if (autoOpenedKeyRef.current !== openKey) {
      autoOpenedKeyRef.current = openKey;
      setSelectedTicket({ code: requestedTicketCodes[0], userId });
    }
  }, [isSameAccountParams, userId, location.key, requestedTicketCodesKey, requestedTicketCodes]);

  const {
    data: ticketPages,
    isLoading,
    isError,
    isFetchNextPageError,
    isRefetching,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery<TicketItem[]>({
    queryKey: myTicketsQueryKey(userId),
    queryFn: ({ pageParam }) => getMyTickets(pageParam as number, TICKETS_PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === TICKETS_PAGE_SIZE ? allPages.length + 1 : undefined,
    staleTime: 30 * 1000,
  });

  const listedTickets = useMemo(() => {
    if (!ticketPages?.pages) return [];
    const seen = new Set<string>();
    const flat: TicketItem[] = [];
    for (const page of ticketPages.pages) {
      for (const item of page) {
        if (!seen.has(item.ticket_code)) {
          seen.add(item.ticket_code);
          flat.push(item);
        }
      }
    }
    return flat;
  }, [ticketPages]);

  const listedTicketCodes = useMemo(
    () => new Set(listedTickets.map((t) => t.ticket_code)),
    [listedTickets]
  );

  // Resolve handed-off order tickets that fall outside the fetched page window via GET /tickets/{code}.
  const missingRequestedCodes = useMemo(() => {
    if (isLoading || requestedTicketCodes.length === 0) return [];
    return requestedTicketCodes.filter((code) => !listedTicketCodes.has(code));
  }, [isLoading, requestedTicketCodes, listedTicketCodes]);

  const requestedTicketQueries = useQueries({
    queries: missingRequestedCodes.map((code) => ({
      queryKey: ticketDetailQueryKey(userId, code),
      queryFn: () => getTicketDetail(code),
      staleTime: 30 * 1000,
      retry: false,
    })),
  });

  const failedRequestedTickets = useMemo(
    () =>
      missingRequestedCodes
        .map((code, idx) => ({ code, query: requestedTicketQueries[idx] }))
        .filter((entry) => Boolean(entry.query?.isError)),
    [missingRequestedCodes, requestedTicketQueries]
  );

  const isLoadingRequestedTickets = requestedTicketQueries.some((q) => q.isPending);
  const hasInitialListError = isError && !isFetchNextPageError;

  const tickets = useMemo(() => {
    const extra = requestedTicketQueries
      .map((q) => q.data)
      .filter((item): item is TicketItem => Boolean(item) && !listedTicketCodes.has(item!.ticket_code));
    if (extra.length === 0) return listedTickets;
    const seen = new Set(listedTicketCodes);
    const merged = [...listedTickets];
    for (const item of extra) {
      if (!seen.has(item.ticket_code)) {
        seen.add(item.ticket_code);
        merged.push(item);
      }
    }
    return merged;
  }, [listedTickets, listedTicketCodes, requestedTicketQueries]);

  // Upcoming: soonest first. History: most recent first.
  const { upcoming, history } = useMemo(() => {
    const now = new Date();
    const time = (t: TicketItem) => new Date(t.start_at).getTime();
    const up = tickets.filter((t) => !isTicketHistory(t, now)).sort((a, b) => time(a) - time(b));
    const past = tickets.filter((t) => isTicketHistory(t, now)).sort((a, b) => time(b) - time(a));
    return { upcoming: up, history: past };
  }, [tickets]);

  // Default tab: upcoming when there is something to watch, otherwise history.
  const activeTab: TicketTab =
    tab ?? (upcoming.length > 0 || history.length === 0 ? 'upcoming' : 'history');
  const visibleTickets =
    activeTab === 'upcoming'
      ? upcoming
      : activeTab === 'history'
        ? history
        : [...upcoming, ...history];
  const tabCounts: Record<TicketTab, number> = {
    upcoming: upcoming.length,
    history: history.length,
    all: tickets.length,
  };

  const showSuccessBanner =
    !isBannerDismissed &&
    newTicketCodes.size > 0 &&
    tickets.some((t) => newTicketCodes.has(t.ticket_code));

  const now = new Date();

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 1, starOpacity: 1 }}
        shootingStars={{ count: 6, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 520, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        {/* Page title with a faint film strip behind it */}
        <div className="relative mb-6">
          <div
            className="absolute -top-8 left-1/2 -translate-x-1/2 w-screen max-w-7xl h-48 sm:h-56 pointer-events-none overflow-hidden z-0 select-none opacity-15 sm:opacity-25"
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
                Vé & lịch sử
              </span>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
                Vé của tôi
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-cinema-muted">
                Quản lý các vé xem phim đã thanh toán và xuất trình mã QR tại cổng soát vé.
              </p>
              <div className="w-16 h-1 bg-gradient-to-r from-brand to-rose-400 rounded-full mt-3.5" />
            </div>

            <Link
              to="/orders"
              className="inline-flex items-center gap-2 self-start sm:self-end px-4 py-2.5 min-h-[42px] rounded-full bg-white/5 hover:bg-white/10 border border-white/15 hover:border-white/30 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <Receipt className="w-4 h-4 text-brand" />
              <span>Lịch sử đơn hàng</span>
            </Link>
          </div>
        </div>

        {/* Success banner after paying */}
        {showSuccessBanner && (
          <div
            role="status"
            className="mb-6 p-4 rounded-card bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-between gap-3 text-sm shadow-lg backdrop-blur-md"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 shrink-0 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <PartyPopper className="w-5 h-5 text-emerald-300" />
              </span>
              <div>
                <p className="font-bold text-emerald-200">Đặt vé thành công!</p>
                <p className="text-xs text-emerald-100/70">
                  Các vé vừa thanh toán được đánh dấu “Mới” bên dưới.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsBannerDismissed(true)}
              className="p-1.5 rounded-full text-emerald-200/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Inline initial list failure when handed-off tickets are retained or loading */}
        {!isLoading &&
          hasInitialListError &&
          (tickets.length > 0 || failedRequestedTickets.length > 0 || isLoadingRequestedTickets) && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-2xl bg-red-500/15 border border-red-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
            >
              <div className="flex items-start gap-2.5 text-red-200">
                <AlertCircle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Không thể tải đầy đủ danh sách vé</p>
                  <p className="text-xs text-red-100/75 mt-0.5">
                    Các vé đã tải bên dưới vẫn được giữ lại. Vui lòng thử tải lại danh sách vé.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isRefetching}
                onClick={() => refetch()}
                className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-xs font-bold text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isRefetching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Thử tải lại danh sách</span>
              </button>
            </div>
          )}

        {/* Inline recovery for failed handed-off order tickets */}
        {!isLoading && failedRequestedTickets.length > 0 && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-sm space-y-3"
          >
            <div className="flex items-start gap-2.5 text-amber-200">
              <AlertCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Không thể tải một số vé từ đơn hàng</p>
                <p className="text-xs text-amber-100/75 mt-0.5">
                  Các vé khác đã tải vẫn hiển thị bình thường. Bạn có thể thử tải lại từng mã vé bên dưới.
                </p>
              </div>
            </div>
            <ul className="space-y-2">
              {failedRequestedTickets.map(({ code, query }) => (
                <li
                  key={code}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/25 border border-white/10 px-3.5 py-2"
                >
                  <span className="font-mono text-xs font-bold text-white">{code}</span>
                  <button
                    type="button"
                    disabled={query.isFetching}
                    onClick={() => query.refetch()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {query.isFetching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Thử lại vé {code}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {isLoading ||
        (isLoadingRequestedTickets && tickets.length === 0 && failedRequestedTickets.length === 0) ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-pulse">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-52 rounded-2xl bg-cinema-card/50 border border-cinema-border/50"
              />
            ))}
          </div>
        ) : hasInitialListError && tickets.length === 0 && failedRequestedTickets.length === 0 ? (
          <ErrorState
            title="Không thể tải danh sách vé"
            message="Đã có lỗi xảy ra khi kết nối tới máy chủ. Vui lòng thử lại."
            retryText="Thử lại"
            onRetry={() => refetch()}
          />
        ) : tickets.length === 0 && failedRequestedTickets.length === 0 ? (
          <EmptyState
            type="now_showing"
            title="Chưa có vé nào"
            description="Bạn chưa có vé xem phim nào. Khám phá các bộ phim hấp dẫn và đặt vé ngay nhé!"
            actionText="Khám phá phim"
            onAction={() => navigate('/')}
          />
        ) : tickets.length === 0 ? null : (
          <>
            {/* Tabs */}
            <div
              role="tablist"
              aria-label="Lọc vé"
              className="flex gap-1 border-b border-white/10 mb-6 overflow-x-auto no-scrollbar"
            >
              {(Object.keys(TAB_LABELS) as TicketTab[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === key}
                  onClick={() => setTab(key)}
                  className={cn(
                    'px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer',
                    activeTab === key
                      ? 'border-brand text-white'
                      : 'border-transparent text-cinema-muted hover:text-white'
                  )}
                >
                  {TAB_LABELS[key]}
                  {key !== 'all' && (
                    <span
                      className={cn(
                        'ml-1.5 inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full text-[11px] font-bold',
                        activeTab === key ? 'bg-brand text-white' : 'bg-white/10 text-cinema-muted'
                      )}
                    >
                      {tabCounts[key]}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {visibleTickets.length === 0 ? (
              <div className="py-16 text-center text-sm text-cinema-muted">
                {activeTab === 'upcoming' ? (
                  <>
                    <p>Bạn chưa có vé nào sắp chiếu.</p>
                    <button
                      type="button"
                      onClick={() => navigate('/')}
                      className="mt-3 text-brand font-semibold hover:underline cursor-pointer"
                    >
                      Khám phá phim đang chiếu
                    </button>
                  </>
                ) : (
                  <p>Chưa có vé nào trong lịch sử.</p>
                )}
                {(hasNextPage || isFetchNextPageError) && (
                  <div className="mt-4 flex flex-col items-center gap-2">
                    {isFetchNextPageError && (
                      <p role="alert" className="text-xs text-red-300">
                        Không thể tải thêm vé. Vui lòng thử lại.
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={isFetchingNextPage}
                      onClick={() => fetchNextPage()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isFetchingNextPage && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isFetchNextPageError ? 'Thử tải thêm lại' : 'Tải thêm vé'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Two columns from 1024px, one on phones */
              <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {visibleTickets.map((ticket) => {
                  const isNew = newTicketCodes.has(ticket.ticket_code);
                  const isPast = isTicketHistory(ticket, now);
                  const badge = getStatusBadge(ticket, now);
                  const BadgeIcon = badge.icon;
                  const { time, date } = formatVietnamTicketDate(ticket.start_at);
                  const notchBorder = isPast
                    ? 'border-white/10'
                    : isNew
                      ? 'border-emerald-400/70'
                      : 'border-white/15';

                  return (
                    <article
                      key={ticket.ticket_code}
                      aria-label={`Vé ${ticket.movie_title}, ghế ${ticket.seat_label}`}
                      className={cn(
                        'relative group transition-all duration-300',
                        isPast && 'opacity-55'
                      )}
                    >
                      {/* Punched notches on both sides */}
                      <div
                        className={cn(
                          'absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#0B0E1A] border z-20 pointer-events-none',
                          notchBorder
                        )}
                        aria-hidden="true"
                      />
                      <div
                        className={cn(
                          'absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#0B0E1A] border z-20 pointer-events-none',
                          notchBorder
                        )}
                        aria-hidden="true"
                      />

                      <div
                        className={cn(
                          'relative rounded-2xl bg-[#101426]/80 backdrop-blur-md border p-4 sm:p-5 flex flex-col justify-between transition-all duration-300',
                          isPast
                            ? 'border-white/10'
                            : isNew
                              ? 'border-emerald-400/70 ring-2 ring-emerald-400/60 shadow-[0_0_32px_rgba(16,185,129,0.35)]'
                              : 'border-white/15 hover:border-white/30 shadow-[0_0_24px_rgba(0,0,0,0.25)]'
                        )}
                        style={{
                          maskImage:
                            'radial-gradient(circle 12px at 0% 50%, transparent 11px, black 12px), radial-gradient(circle 12px at 100% 50%, transparent 11px, black 12px)',
                          WebkitMaskImage:
                            'radial-gradient(circle 12px at 0% 50%, transparent 11px, black 12px), radial-gradient(circle 12px at 100% 50%, transparent 11px, black 12px)',
                          maskComposite: 'intersect',
                          WebkitMaskComposite: 'destination-in',
                        }}
                      >
                        <div className="flex flex-col sm:flex-row items-stretch gap-4 sm:gap-5">
                          {/* Poster 2:3 */}
                          <div className="w-24 sm:w-28 md:w-32 lg:w-36 shrink-0 aspect-[2/3] rounded-xl overflow-hidden self-start sm:self-center shadow-md relative bg-cinema-dark border border-white/10">
                            {ticket.poster_url ? (
                              <img
                                src={tmdbImage(ticket.poster_url, 'w342')}
                                alt={ticket.movie_title}
                                className={cn(
                                  'w-full h-full object-cover rounded-xl',
                                  isPast && 'grayscale'
                                )}
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                  const fallback = e.currentTarget.parentElement?.querySelector(
                                    '.poster-fallback'
                                  ) as HTMLElement;
                                  if (fallback) fallback.style.display = 'flex';
                                }}
                              />
                            ) : null}
                            <div
                              className={cn(
                                'poster-fallback w-full h-full rounded-xl bg-gradient-to-br from-[#1b213b] via-[#14182b] to-[#0c0f1d] flex-col items-center justify-center p-2 text-center text-cinema-muted',
                                ticket.poster_url ? 'hidden' : 'flex'
                              )}
                            >
                              <Film className="w-8 h-8 opacity-40 mb-1 text-cinema-muted" />
                              <span className="text-[10px] font-semibold tracking-wider uppercase opacity-40">
                                CineGo
                              </span>
                            </div>
                          </div>

                          <div className="flex-1 min-w-0 flex flex-col justify-between">
                            <div>
                              {/* Status, "new" and countdown badges */}
                              <div className="flex items-center gap-1.5 flex-wrap mb-2">
                                <span
                                  className={cn(
                                    'text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0',
                                    badge.className
                                  )}
                                >
                                  <BadgeIcon className="w-3.5 h-3.5" />
                                  {badge.label}
                                </span>
                                {isNew && (
                                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-1 rounded-full bg-amber-300 text-amber-950 shadow-sm">
                                    ✨ Mới
                                  </span>
                                )}
                                {!isPast && (
                                  <span className="text-[11px] font-semibold px-2 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200">
                                    {describeUpcoming(ticket.start_at, now)}
                                  </span>
                                )}
                              </div>

                              <h2 className="text-lg sm:text-xl font-extrabold text-white line-clamp-2 leading-snug mb-2.5">
                                {ticket.movie_title}
                              </h2>

                              <div className="space-y-1.5 text-xs text-cinema-muted">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                  <div className="flex items-center gap-1.5 text-slate-200">
                                    <Clock className="w-3.5 h-3.5 text-cinema-muted shrink-0" />
                                    <span className="font-semibold">{time}</span>
                                  </div>
                                  <span className="text-white/20">|</span>
                                  <div className="flex items-center gap-1.5">
                                    <Calendar className="w-3.5 h-3.5 text-cinema-muted shrink-0" />
                                    <span>{date}</span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 truncate">
                                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {ticket.cinema_name} — {formatHallName(ticket.hall_name)}
                                  </span>
                                </div>

                                {ticket.checked_in_at && (
                                  <div className="flex items-center gap-1.5 text-[11px] pt-0.5">
                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                    <span>
                                      Đã check-in: {formatVietnamDateTime(ticket.checked_in_at)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Perforation */}
                            <div className="border-t-2 border-dashed border-white/15 my-3" />

                            {/* Seat + short code, QR button */}
                            <div className="flex items-end justify-between gap-3">
                              <div className="min-w-0">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-cinema-muted block leading-tight">
                                  Ghế
                                </span>
                                <div className="flex items-baseline gap-2">
                                  <span
                                    className={cn(
                                      'text-2xl sm:text-3xl font-black tracking-tight leading-none',
                                      isPast ? 'text-slate-400' : 'text-white'
                                    )}
                                  >
                                    {ticket.seat_label}
                                  </span>
                                  {ticket.seat_type && (
                                    <span
                                      className={cn(
                                        'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border',
                                        isPast
                                          ? 'border-white/15 text-slate-400'
                                          : ticket.seat_type === 'vip'
                                            ? 'border-amber-400/50 text-amber-300 bg-amber-400/10'
                                            : ticket.seat_type === 'couple'
                                              ? 'border-pink-400/50 text-pink-300 bg-pink-400/10'
                                              : 'border-white/20 text-slate-300 bg-white/5'
                                      )}
                                    >
                                      {seatTypeLabel(ticket.seat_type)}
                                    </span>
                                  )}
                                </div>
                                <span className="mt-1 block font-mono text-[11px] text-cinema-muted">
                                  {shortTicketCode(ticket.ticket_code)}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => selectTicket(ticket.ticket_code)}
                                className={cn(
                                  'inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-full text-xs font-bold transition-all duration-200 cursor-pointer shadow-md active:scale-95 shrink-0',
                                  isPast
                                    ? 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/15'
                                    : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/40 hover:text-white'
                                )}
                              >
                                <QrCode className="w-4 h-4" />
                                <span>{isPast ? 'Xem chi tiết' : 'Xem QR'}</span>
                                <span className="text-base font-bold leading-none">›</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              {(hasNextPage || isFetchNextPageError) && (
                <div className="mt-8 flex flex-col items-center gap-3">
                  {isFetchNextPageError && (
                    <div
                      role="alert"
                      className="px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
                      <span>Không thể tải thêm vé. Các vé đã tải vẫn được giữ bên trên.</span>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={isFetchingNextPage}
                    onClick={() => fetchNextPage()}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 hover:border-white/30 text-xs font-semibold text-slate-200 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isFetchingNextPage && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isFetchingNextPage
                        ? 'Đang tải thêm vé...'
                        : isFetchNextPageError
                          ? 'Thử tải thêm lại'
                          : 'Tải thêm vé'}
                    </span>
                  </button>
                </div>
              )}
              </>
            )}
          </>
        )}

        {selectedTicketCode && (
          <TicketDetailModal
            ticketCode={selectedTicketCode}
            tickets={tickets}
            getBadge={(t) => getStatusBadge(t, new Date())}
            onSelect={(code) => selectTicket(code)}
            onClose={() => selectTicket(null)}
          />
        )}
      </main>

      <Footer />
    </div>
  );
};

export default TicketsPage;
