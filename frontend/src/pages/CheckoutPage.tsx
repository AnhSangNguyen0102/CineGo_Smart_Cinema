import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Film,
  Hourglass,
  Info,
  Loader2,
  Lock,
  Minus,
  Plus,
  Popcorn,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import BookingStepper from '../components/booking/BookingStepper';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { FOOD_CATEGORY_TABS, PAYMENT_OPTIONS } from '../components/booking/paymentMethods';
import { summarizeSeats } from '../components/booking/seatTypes';
import { getFoodImage } from '../components/booking/foodImages';
import { readStoredAccessToken, useAuthStore } from '../store/authStore';
import { useBookingStore } from '../store/bookingStore';
import { releaseHold } from '../api/booking';
import {
  listFood,
  createOrder,
  cancelOrder,
  payOrder,
  previewVoucher,
  FoodItem,
  OrderResponse,
  VoucherPreview,
} from '../api/orders';
import { formatCurrencyVND, formatDate, formatHallName, formatTime } from '../utils/formatters';
import { cn } from '../utils/cn';
import { tmdbImage } from '../utils/tmdbImage';

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'idem-' + Math.random().toString(36).substring(2, 15) + '-' + Date.now();
}

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const { showtime, selectedSeats, holdIds, expiresAt, orderId, setOrderId, reset } =
    useBookingStore();

  // Wait for persist rehydration before deciding whether to redirect
  const [hasHydrated, setHasHydrated] = useState(() => {
    return useBookingStore.persist?.hasHydrated ? useBookingStore.persist.hasHydrated() : true;
  });

  useEffect(() => {
    if (!useBookingStore.persist?.hasHydrated) return;
    if (useBookingStore.persist.hasHydrated()) {
      setHasHydrated(true);
      return;
    }
    const unsub = useBookingStore.persist.onFinishHydration(() => {
      setHasHydrated(true);
    });
    return () => {
      unsub();
    };
  }, []);

  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [expiredShowtimeId, setExpiredShowtimeId] = useState<string | null>(null);

  // Concession quantities: food_item_id -> quantity (0..20)
  const [foodQuantities, setFoodQuantities] = useState<Record<string, number>>({});

  // Voucher state: the typed code, and the voucher the server accepted for the current cart
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherPreview | null>(null);
  const [isApplyingVoucher, setIsApplyingVoucher] = useState(false);

  // Food category tab ('all' or a backend category name)
  const [foodTab, setFoodTab] = useState('all');

  // Order creation state
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [createOrderError, setCreateOrderError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderResponse | null>(null);

  // Payment method & simulation state
  const [paymentOptionId, setPaymentOptionId] = useState(PAYMENT_OPTIONS[0].id);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  // Cancellation state
  const [isCancelling, setIsCancelling] = useState(false);

  // 1. Compute countdown timer
  useEffect(() => {
    if (!expiresAt) return;
    const target = new Date(expiresAt).getTime();

    const updateTimer = () => {
      const now = Date.now();
      const diff = Math.max(0, Math.floor((target - now) / 1000));
      setTimeLeft(diff);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  const isExpired = useMemo(() => {
    if (timeLeft !== null) {
      return timeLeft <= 0;
    }
    if (expiresAt) {
      return new Date(expiresAt).getTime() <= Date.now();
    }
    return false;
  }, [timeLeft, expiresAt]);

  const hasSeatIds = Boolean(selectedSeats && selectedSeats.length > 0);
  const hasHoldIds = Boolean(holdIds && holdIds.length > 0);
  const hasSeats = hasSeatIds && hasHoldIds;

  const confirmDisabledReason = useMemo(() => {
    if (!hasSeats) {
      return 'Chưa có thông tin ghế hoặc mã giữ chỗ. Vui lòng chọn ghế trước.';
    }
    if (isExpired) {
      return 'Thời gian giữ ghế đã hết hạn. Vui lòng quay lại chọn ghế.';
    }
    return '';
  }, [hasSeats, isExpired]);

  const isConfirmDisabled = Boolean(confirmDisabledReason);

  // Set right before this page clears the store and navigates away itself (paid or cancelled),
  // so the redirect below does not send the user home instead.
  const leavingRef = useRef(false);
  const mountedRef = useRef(true);
  const localOrderIdRef = useRef<string | null>(null);
  const prevUserIdRef = useRef<string | null>(userId);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Clear local order state if the active account changes while CheckoutPage is mounted.
  useEffect(() => {
    if (prevUserIdRef.current === userId) return;
    prevUserIdRef.current = userId;
    localOrderIdRef.current = null;
    setConfirmedOrder(null);
    setCreateOrderError(null);
    setPaymentError(null);
  }, [userId]);

  const hasStoredPendingOrder = Boolean(
    hasHydrated && orderId && !confirmedOrder && localOrderIdRef.current !== orderId
  );

  // 2. After rehydration, resume any already-created pending order on its detail page rather than
  // letting CheckoutPage attempt to create a duplicate order; otherwise redirect home if no holds exist.
  useEffect(() => {
    if (!hasHydrated || leavingRef.current) return;
    if (orderId && !confirmedOrder && localOrderIdRef.current !== orderId) {
      leavingRef.current = true;
      navigate(`/orders/${orderId}`, { replace: true });
      return;
    }
    if (isExpired) return;
    if (!holdIds || holdIds.length === 0) {
      navigate('/', { replace: true });
    }
  }, [hasHydrated, orderId, confirmedOrder, holdIds, isExpired, navigate]);

  // 3. Fetch available food items
  const {
    data: foodItems = [],
    isLoading: isFoodLoading,
    isError: isFoodError,
    refetch: refetchFood,
  } = useQuery<FoodItem[]>({
    queryKey: ['food-items'],
    queryFn: listFood,
    staleTime: 5 * 60 * 1000,
  });

  // Tabs: "Tất cả", the known categories that have items, then any other category as-is
  const foodTabs = useMemo(() => {
    const present = new Set(foodItems.map((f) => f.category));
    const known = FOOD_CATEGORY_TABS.filter((t) => present.has(t.id));
    const extra = [...present]
      .filter((c) => !FOOD_CATEGORY_TABS.some((t) => t.id === c))
      .map((c) => ({ id: c, label: c }));
    return [{ id: 'all', label: 'Tất cả' }, ...known, ...extra];
  }, [foodItems]);

  const visibleFood = useMemo(
    () => (foodTab === 'all' ? foodItems : foodItems.filter((f) => f.category === foodTab)),
    [foodItems, foodTab]
  );

  // Quantity change handler (locked once the order exists)
  const handleQuantityChange = (id: string, delta: number) => {
    if (confirmedOrder) return;
    setFoodQuantities((prev) => {
      const current = prev[id] || 0;
      const next = Math.max(0, Math.min(20, current + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  // Provisional pricing shown until the server creates the order
  const provisionalSeatsTotal = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + s.price, 0),
    [selectedSeats]
  );

  const chosenFood = useMemo(
    () =>
      Object.entries(foodQuantities)
        .map(([id, qty]) => ({ item: foodItems.find((f) => f.id === id), qty }))
        .filter(
          (entry): entry is { item: FoodItem; qty: number } => Boolean(entry.item) && entry.qty > 0
        ),
    [foodQuantities, foodItems]
  );

  const provisionalFoodTotal = useMemo(
    () => chosenFood.reduce((sum, { item, qty }) => sum + item.price * qty, 0),
    [chosenFood]
  );

  const provisionalSubtotal = provisionalSeatsTotal + provisionalFoodTotal;

  const voucherInvalidMessage =
    'Mã giảm giá không hợp lệ hoặc không đủ điều kiện áp dụng (hết hạn, hết lượt dùng hoặc đơn hàng chưa đạt giá trị tối thiểu).';

  // Apply a voucher: the server checks it against the current cart
  const handleApplyVoucher = async () => {
    const code = voucherCode.trim().toUpperCase();
    if (!code || confirmedOrder) return;
    setIsApplyingVoucher(true);
    setVoucherError(null);
    try {
      setAppliedVoucher(await previewVoucher(code, provisionalSubtotal));
    } catch (err: any) {
      setAppliedVoucher(null);
      setVoucherError(
        err?.response?.status === 422
          ? voucherInvalidMessage
          : 'Không thể kiểm tra mã giảm giá lúc này. Vui lòng thử lại.'
      );
    } finally {
      setIsApplyingVoucher(false);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherCode('');
    setVoucherError(null);
  };

  // Re-check the applied voucher when the cart total changes (minimum order, percent discounts)
  const appliedCode = appliedVoucher?.code;
  useEffect(() => {
    if (!appliedCode || confirmedOrder) return;
    let cancelled = false;
    previewVoucher(appliedCode, provisionalSubtotal)
      .then((preview) => {
        if (!cancelled) setAppliedVoucher(preview);
      })
      .catch(() => {
        if (cancelled) return;
        setAppliedVoucher(null);
        setVoucherError(`Mã ${appliedCode} không còn áp dụng cho đơn hiện tại.`);
      });
    return () => {
      cancelled = true;
    };
    // Only the cart total should trigger a re-check; the code itself was just validated.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provisionalSubtotal]);

  const voucherDiscount = appliedVoucher
    ? Math.min(appliedVoucher.discount, provisionalSubtotal)
    : 0;

  // Once the order exists, the server's figures win
  const foodTotal = confirmedOrder
    ? confirmedOrder.subtotal - provisionalSeatsTotal
    : provisionalFoodTotal;
  const discount = confirmedOrder ? confirmedOrder.discount : voucherDiscount;
  const grandTotal = confirmedOrder ? confirmedOrder.total : provisionalSubtotal - voucherDiscount;

  // Step A: create the order (POST /orders). Returns null when it failed.
  const createOrderStep = async (): Promise<OrderResponse | null> => {
    if (!showtime || selectedSeats.length === 0) return null;
    const initialBooking = useBookingStore.getState();
    if (initialBooking.orderId) {
      leavingRef.current = true;
      navigate(`/orders/${initialBooking.orderId}`, { replace: true });
      return null;
    }

    const initialAuth = useAuthStore.getState();
    const capturedUserId = initialAuth.user?.id ?? null;
    const capturedToken = initialAuth.access_token;
    if (capturedToken && readStoredAccessToken() !== capturedToken) {
      void useAuthStore.persist?.rehydrate?.();
      return null;
    }

    setIsCreatingOrder(true);
    setCreateOrderError(null);

    const capturedShowtimeId = initialBooking.showtime?.id ?? null;
    const capturedExpiresAt = initialBooking.expiresAt;
    const capturedHoldIds = [...initialBooking.holdIds];
    const capturedSeatIds = initialBooking.selectedSeats.map((s) => s.id);

    const isSameSession = () => {
      const currentAuth = useAuthStore.getState();
      if (
        (currentAuth.user?.id ?? null) !== capturedUserId ||
        currentAuth.access_token !== capturedToken
      ) {
        return false;
      }
      if (capturedToken && readStoredAccessToken() !== capturedToken) {
        return false;
      }
      return true;
    };

    const isSameBooking = () => {
      const current = useBookingStore.getState();
      return (
        current.showtime?.id === capturedShowtimeId &&
        current.expiresAt === capturedExpiresAt &&
        current.holdIds.length === capturedHoldIds.length &&
        current.holdIds.every((id, idx) => id === capturedHoldIds[idx]) &&
        current.selectedSeats.length === capturedSeatIds.length &&
        current.selectedSeats.every((s, idx) => s.id === capturedSeatIds[idx])
      );
    };

    try {
      const order = await createOrder({
        showtime_id: showtime.id,
        seat_ids: selectedSeats.map((s) => s.id),
        food_items: chosenFood.map(({ item, qty }) => ({ food_item_id: item.id, quantity: qty })),
        voucher_code: appliedVoucher?.code,
      });
      if (!isSameSession()) {
        if (capturedToken && readStoredAccessToken() !== capturedToken) {
          void useAuthStore.persist?.rehydrate?.();
        }
        return null;
      }
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      if (!isSameBooking()) {
        return null;
      }
      if (mountedRef.current) {
        localOrderIdRef.current = order.id;
      }
      setOrderId(order.id);
      if (!mountedRef.current) {
        return null;
      }
      setConfirmedOrder(order);
      // Fresh idempotency key for this newly created order
      idempotencyKeyRef.current = generateIdempotencyKey();
      return order;
    } catch (err: any) {
      if (!isSameSession()) {
        if (capturedToken && readStoredAccessToken() !== capturedToken) {
          void useAuthStore.persist?.rehydrate?.();
        }
        return null;
      }
      if (!mountedRef.current || !isSameBooking()) {
        return null;
      }
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail;
      const detailStr = typeof detail === 'string' ? detail : '';

      if (status === 422) {
        setAppliedVoucher(null);
        setVoucherError(voucherInvalidMessage);
        setCreateOrderError(
          'Mã giảm giá không còn hợp lệ và đã được gỡ. Vui lòng kiểm tra lại tổng tiền.'
        );
      } else if (
        status === 409 &&
        (detailStr.includes('no longer held') || detailStr.includes('expired'))
      ) {
        setCreateOrderError(
          'Thời gian giữ ghế đã hết hạn hoặc ghế không còn khả dụng. Vui lòng chọn lại ghế.'
        );
      } else {
        setCreateOrderError(
          detailStr || err?.message || 'Có lỗi xảy ra khi tạo đơn hàng. Vui lòng thử lại.'
        );
      }
      return null;
    } finally {
      if (mountedRef.current) {
        setIsCreatingOrder(false);
      }
    }
  };

  // Step B: pay the order (POST /orders/:id/payments)
  const payStep = async (order: OrderResponse) => {
    const initialAuth = useAuthStore.getState();
    const capturedUserId = initialAuth.user?.id ?? null;
    const capturedToken = initialAuth.access_token;
    if (capturedToken && readStoredAccessToken() !== capturedToken) {
      void useAuthStore.persist?.rehydrate?.();
      return;
    }

    const isSameSession = () => {
      const currentAuth = useAuthStore.getState();
      if (
        (currentAuth.user?.id ?? null) !== capturedUserId ||
        currentAuth.access_token !== capturedToken
      ) {
        return false;
      }
      if (capturedToken && readStoredAccessToken() !== capturedToken) {
        return false;
      }
      return true;
    };

    setIsPaying(true);
    setPaymentError(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }
    const currentKey = idempotencyKeyRef.current;
    const option = PAYMENT_OPTIONS.find((o) => o.id === paymentOptionId) ?? PAYMENT_OPTIONS[0];

    try {
      const res = await payOrder(order.id, {
        idempotency_key: currentKey,
        payment_method: option.method,
        simulated_result: simulateFailure ? 'failed' : 'succeeded',
      });

      if (!isSameSession()) {
        if (capturedToken && readStoredAccessToken() !== capturedToken) {
          void useAuthStore.persist?.rehydrate?.();
        }
        return;
      }

      if (res.status === 'succeeded') {
        void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
        void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
        void queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
        void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
        void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
        void queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });
        leavingRef.current = true;
        reset();
        const ticketCodesParam = res.ticket_codes?.length
          ? `?new=${encodeURIComponent(res.ticket_codes.join(','))}`
          : '';
        navigate(`/tickets${ticketCodesParam}`, { replace: true });
      } else {
        void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
        void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
        idempotencyKeyRef.current = generateIdempotencyKey();
        setPaymentError(
          'Giao dịch không thành công (mô phỏng thất bại). Vui lòng thử lại hoặc chọn phương thức khác.'
        );
      }
    } catch (err: any) {
      if (!isSameSession()) {
        if (capturedToken && readStoredAccessToken() !== capturedToken) {
          void useAuthStore.persist?.rehydrate?.();
        }
        return;
      }
      if (err?.response) {
        // Server replied with an error: prepare a new idempotency key for the next attempt
        idempotencyKeyRef.current = generateIdempotencyKey();
        setPaymentError(
          err.response.data?.detail || 'Thanh toán không thành công. Vui lòng thử lại.'
        );
      } else {
        // Network error: keep the same idempotency key so a retry cannot charge twice
        setPaymentError('Lỗi kết nối mạng khi thanh toán. Bấm "Xác nhận thanh toán" để gửi lại.');
      }
    } finally {
      if (mountedRef.current) {
        setIsPaying(false);
      }
    }
  };

  // One button: create the order if it does not exist yet, then pay it
  const handleCheckout = async () => {
    const order = confirmedOrder ?? (await createOrderStep());
    if (order) await payStep(order);
  };

  // Cancel booking
  const handleCancelBooking = async () => {
    setIsCancelling(true);
    const targetShowtimeId = showtime?.id || expiredShowtimeId;

    try {
      if (confirmedOrder) {
        await cancelOrder(confirmedOrder.id);
        void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
        void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
      } else if (holdIds.length > 0) {
        await Promise.allSettled(holdIds.map((id) => releaseHold(id)));
      }
    } catch (err) {
      console.warn('Lỗi khi hủy trên server:', err);
    } finally {
      leavingRef.current = true;
      reset();
      setIsCancelling(false);
      navigate(targetShowtimeId ? `/showtimes/${targetShowtimeId}/seats` : '/');
    }
  };

  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const isBusy = isCreatingOrder || isPaying;
  const isLocked = Boolean(confirmedOrder);
  const metaLine = [showtime?.language, showtime?.ageRating].filter(Boolean).join(' • ');

  // While store is rehydrating from sessionStorage or redirecting to a stored pending order, show clean loading view
  if (!hasHydrated || hasStoredPendingOrder) {
    return (
      <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
        <Navbar />
        <main className="relative z-10 flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full flex items-center justify-center">
          <div className="flex items-center gap-3 text-cinema-muted text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-brand" />
            <span>Đang tải thông tin đơn hàng...</span>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const sectionTitle =
    'flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-white';
  const qtyButton =
    'w-7 h-7 rounded-md border border-white/20 text-white flex items-center justify-center hover:bg-white/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer';
  const errorBox =
    'p-3 rounded-lg bg-red-500/15 border border-red-500/30 text-xs text-red-200 flex items-start gap-2';

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.9, starOpacity: 0.8 }}
        shootingStars={{ count: 4, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 500, easing: 0.08 }}
      />

      <Navbar />
      <BookingStepper current={3} />

      <main className="relative z-10 flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
        {/* Top row: back + hold countdown */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={() => navigate(showtime ? `/showtimes/${showtime.id}/seats` : '/')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại sơ đồ ghế</span>
          </button>

          {timeLeft !== null && !isExpired && (
            <div
              role="timer"
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-bold',
                timeLeft <= 60
                  ? 'bg-red-500/15 border-red-500/50 text-red-300 animate-pulse'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              )}
            >
              <Hourglass className="w-4 h-4" />
              <span>
                Thời gian giữ ghế còn:{' '}
                <span className="tabular-nums text-base">{formatCountdown(timeLeft)}</span>
              </span>
            </div>
          )}
        </div>

        {/* Expired Alert */}
        {isExpired && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-card bg-red-500/15 border border-red-500/30 text-red-200 text-sm flex items-start gap-3 animate-fade-in"
          >
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold">Đã hết thời gian giữ ghế!</p>
              <p className="text-xs text-red-300 mt-0.5">
                Ghế của bạn đã tự động được giải phóng để nhường cho khách hàng khác. Vui lòng chọn
                lại ghế.
              </p>
              <Link
                to={
                  showtime?.id
                    ? `/showtimes/${showtime.id}/seats`
                    : expiredShowtimeId
                      ? `/showtimes/${expiredShowtimeId}/seats`
                      : '/'
                }
                onClick={() => reset()}
                className="mt-2 inline-block text-xs font-bold uppercase tracking-wider text-white underline hover:text-red-200 transition-colors"
              >
                Quay lại chọn ghế
              </Link>
            </div>
          </div>
        )}

        {!showtime && !expiredShowtimeId ? (
          <EmptyState
            type="now_showing"
            title="Chưa có thông tin đặt vé"
            description="Bạn chưa chọn suất chiếu hoặc ghế ngồi nào để thanh toán."
            actionText="Khám phá phim"
            onAction={() => navigate('/')}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 lg:gap-8 items-start">
            {/* LEFT: food, payment, voucher */}
            <div className="space-y-8 min-w-0">
              {/* 1. Food & drinks */}
              <section aria-labelledby="food-heading">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h2 id="food-heading" className={sectionTitle}>
                    <Popcorn className="w-4 h-4 text-accent-gold" />
                    1. Chọn bắp nước & combo (tùy chọn)
                  </h2>
                  {isLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                      <Lock className="w-3 h-3" />
                      Đã khóa
                    </span>
                  )}
                </div>

                {foodTabs.length > 2 && (
                  <div
                    role="tablist"
                    aria-label="Loại bắp nước"
                    className="flex gap-1 border-b border-white/10 mb-4 overflow-x-auto no-scrollbar"
                  >
                    {foodTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={foodTab === tab.id}
                        onClick={() => setFoodTab(tab.id)}
                        className={cn(
                          'px-3 py-2 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer',
                          foodTab === tab.id
                            ? 'border-brand text-white'
                            : 'border-transparent text-cinema-muted hover:text-white'
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                {isFoodLoading ? (
                  <div className="flex items-center justify-center py-8 text-cinema-muted gap-2 text-xs">
                    <Loader2 className="w-4 h-4 animate-spin text-brand" />
                    <span>Đang tải danh sách bắp nước...</span>
                  </div>
                ) : isFoodError ? (
                  <ErrorState
                    title="Không thể tải danh sách bắp nước"
                    message="Đã có lỗi xảy ra khi kết nối máy chủ để lấy thông tin bắp nước. Vui lòng thử lại."
                    retryText="Tải lại bắp nước"
                    onRetry={() => refetchFood()}
                  />
                ) : foodItems.length === 0 ? (
                  <div className="p-6 rounded-xl bg-white/5 border border-white/10 text-xs text-cinema-muted text-center py-8">
                    Hiện chưa có bắp nước
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {visibleFood.map((item) => {
                      const qty = foodQuantities[item.id] || 0;
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            'p-3 rounded-xl border flex items-center gap-3 transition-colors',
                            qty > 0
                              ? 'bg-brand/10 border-brand/40'
                              : 'bg-white/[0.04] border-white/10 hover:border-white/20'
                          )}
                        >
                          <div className="w-14 h-14 shrink-0 rounded-lg overflow-hidden bg-orange-50">
                            <img
                              src={getFoodImage(item)}
                              alt=""
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p
                              className="font-semibold text-white text-sm leading-snug truncate"
                              title={item.name}
                            >
                              {item.name}
                            </p>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <p className="text-sm font-bold text-brand">
                                {formatCurrencyVND(item.price)}
                              </p>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={qty === 0 || isLocked}
                                  onClick={() => handleQuantityChange(item.id, -1)}
                                  className={qtyButton}
                                  aria-label={`Giảm ${item.name}`}
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-5 text-center text-sm font-bold text-white tabular-nums">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  disabled={qty >= 20 || isLocked}
                                  onClick={() => handleQuantityChange(item.id, 1)}
                                  className={qtyButton}
                                  aria-label={`Thêm ${item.name}`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 2. Payment method */}
              <section aria-labelledby="payment-heading">
                <h2 id="payment-heading" className={cn(sectionTitle, 'mb-3')}>
                  <CreditCard className="w-4 h-4 text-accent-gold" />
                  2. Phương thức thanh toán
                </h2>
                <div
                  role="radiogroup"
                  aria-labelledby="payment-heading"
                  className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3"
                >
                  {PAYMENT_OPTIONS.map((option) => {
                    const checked = paymentOptionId === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        disabled={isBusy}
                        onClick={() => setPaymentOptionId(option.id)}
                        className={cn(
                          'p-3 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed',
                          checked
                            ? 'bg-brand/10 border-brand/70'
                            : 'bg-white/[0.04] border-white/10 hover:border-white/25'
                        )}
                      >
                        <span
                          className={cn(
                            'w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-[11px] font-black',
                            option.tileClass
                          )}
                          aria-hidden="true"
                        >
                          {option.mark || <CreditCard className="w-4 h-4" />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-white truncate">
                            {option.name}
                          </span>
                          {option.hint && (
                            <span className="block text-[11px] text-cinema-muted truncate">
                              {option.hint}
                            </span>
                          )}
                        </span>
                        <span
                          className={cn(
                            'w-4 h-4 shrink-0 rounded-full border-2 flex items-center justify-center',
                            checked ? 'border-brand' : 'border-white/30'
                          )}
                          aria-hidden="true"
                        >
                          {checked && <span className="w-2 h-2 rounded-full bg-brand" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-cinema-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5" />
                    Môi trường demo: thanh toán được mô phỏng, không trừ tiền thật.
                  </span>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={simulateFailure}
                      onChange={(e) => setSimulateFailure(e.target.checked)}
                      className="w-3.5 h-3.5 accent-brand cursor-pointer"
                    />
                    Mô phỏng thanh toán thất bại
                  </label>
                </div>
              </section>

              {/* 3. Voucher */}
              <section aria-labelledby="voucher-heading">
                <h2 id="voucher-heading" className={cn(sectionTitle, 'mb-3')}>
                  <Tag className="w-4 h-4 text-accent-gold" />
                  3. Mã giảm giá (voucher)
                </h2>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleApplyVoucher();
                  }}
                >
                  <input
                    type="text"
                    aria-label="Mã giảm giá"
                    disabled={isLocked || isApplyingVoucher}
                    value={voucherCode}
                    onChange={(e) => {
                      setVoucherCode(e.target.value.toUpperCase());
                      setVoucherError(null);
                    }}
                    placeholder="Nhập mã giảm giá (VD: CINEGO10, GIAM20K...)"
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-white/5 border border-white/15 text-white text-sm font-mono placeholder:font-sans placeholder:text-cinema-muted/70 focus:outline-none focus:border-brand transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                  <button
                    type="submit"
                    disabled={!voucherCode.trim() || isLocked || isApplyingVoucher}
                    className="shrink-0 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-white text-slate-900 text-sm font-bold uppercase tracking-wide hover:bg-slate-200 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isApplyingVoucher && <Loader2 className="w-4 h-4 animate-spin" />}
                    Áp dụng
                  </button>
                </form>

                {appliedVoucher && (
                  <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      Đã áp dụng mã {appliedVoucher.code}: giảm {formatCurrencyVND(voucherDiscount)}
                    </span>
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={handleRemoveVoucher}
                        className="ml-1 text-emerald-200/70 hover:text-white cursor-pointer"
                        aria-label="Gỡ mã giảm giá"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {voucherError && (
                  <div className={cn(errorBox, 'mt-2 animate-fade-in')}>
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <p>{voucherError}</p>
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT: sticky order summary */}
            <aside
              aria-labelledby="summary-heading"
              className="lg:sticky lg:top-24 rounded-2xl bg-[#0b0f24]/85 backdrop-blur-xl border border-white/10 shadow-2xl shadow-black/50 p-5 space-y-4"
            >
              <h2
                id="summary-heading"
                className="text-sm font-extrabold uppercase tracking-wide text-white"
              >
                Tóm tắt đơn hàng
              </h2>

              {showtime && (
                <>
                  <div className="flex gap-3.5">
                    <div className="w-16 aspect-[2/3] shrink-0 rounded-lg overflow-hidden bg-white/5 border border-white/10 flex items-center justify-center">
                      {showtime.posterUrl ? (
                        <img
                          src={tmdbImage(showtime.posterUrl, 'w185')}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Film className="w-6 h-6 text-cinema-muted" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 self-center">
                      <p className="text-base font-extrabold text-white leading-snug">
                        {showtime.movieTitle}
                      </p>
                      {metaLine && <p className="text-xs text-cinema-muted mt-1">{metaLine}</p>}
                    </div>
                  </div>

                  <dl className="space-y-2 text-xs border-t border-white/10 pt-4">
                    <div className="flex justify-between gap-4">
                      <dt className="text-cinema-muted shrink-0">Rạp</dt>
                      <dd className="text-right text-slate-200">
                        {showtime.cinemaName} — {formatHallName(showtime.hallName)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-cinema-muted shrink-0">Suất chiếu</dt>
                      <dd className="text-right text-slate-200">
                        <span className="font-bold text-white">{formatTime(showtime.startAt)}</span>{' '}
                        · {formatDate(showtime.startAt)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-cinema-muted shrink-0">Ghế</dt>
                      <dd className="text-right text-slate-200">
                        {summarizeSeats(selectedSeats)} · {selectedSeats.length} ghế
                      </dd>
                    </div>
                  </dl>
                </>
              )}

              <dl className="space-y-2 text-xs border-t border-white/10 pt-4">
                <div className="flex justify-between gap-4">
                  <dt className="text-cinema-muted">Tạm tính tiền ghế</dt>
                  <dd className="font-semibold text-slate-200 tabular-nums">
                    {formatCurrencyVND(provisionalSeatsTotal)}
                  </dd>
                </div>
                {foodTotal > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-cinema-muted min-w-0">
                      Bắp nước
                      <span className="block text-[11px] text-cinema-muted/80">
                        {chosenFood.map(({ item, qty }) => `${item.name} ×${qty}`).join(', ')}
                      </span>
                    </dt>
                    <dd className="font-semibold text-slate-200 tabular-nums shrink-0">
                      {formatCurrencyVND(foodTotal)}
                    </dd>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-cinema-muted">
                      Giảm giá voucher{appliedVoucher ? ` (${appliedVoucher.code})` : ''}
                    </dt>
                    <dd className="font-semibold text-emerald-400 tabular-nums">
                      -{formatCurrencyVND(discount)}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="flex items-end justify-between gap-4 border-t border-white/10 pt-4">
                <span className="text-sm font-extrabold uppercase tracking-wide text-white">
                  Tổng thanh toán
                </span>
                <span className="text-2xl font-black text-brand tabular-nums">
                  {formatCurrencyVND(grandTotal)}
                </span>
              </div>

              {confirmedOrder && (
                <p className="text-[11px] text-cinema-muted">
                  <Lock className="inline w-3 h-3 mr-1 -mt-0.5" />
                  Đơn{' '}
                  <Link
                    to={`/orders/${confirmedOrder.id}`}
                    className="font-mono text-accent-gold underline underline-offset-2 hover:text-white transition-colors"
                  >
                    {confirmedOrder.order_code}
                  </Link>{' '}
                  đã được tạo; bắp nước và mã giảm giá đã khóa.
                </p>
              )}

              {createOrderError && (
                <div role="alert" className={errorBox}>
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <p className="flex-1">{createOrderError}</p>
                </div>
              )}
              {paymentError && (
                <div role="alert" className={errorBox}>
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <p className="flex-1">{paymentError}</p>
                </div>
              )}

              <button
                type="button"
                disabled={isConfirmDisabled || isBusy}
                onClick={handleCheckout}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-brand hover:bg-brand-600 text-white font-bold text-sm uppercase shadow-lg shadow-brand/30 hover:shadow-brand/50 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isCreatingOrder ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang tạo đơn hàng...</span>
                  </>
                ) : isPaying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang thanh toán...</span>
                  </>
                ) : (
                  <>
                    <span>Xác nhận thanh toán ({formatCurrencyVND(grandTotal)})</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {confirmDisabledReason && (
                <p
                  data-testid="confirm-disabled-reason"
                  className="text-[11px] text-amber-300/90 flex items-center gap-1.5 font-medium"
                >
                  <Info className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span>{confirmDisabledReason}</span>
                </p>
              )}

              <button
                type="button"
                disabled={isCancelling || isBusy}
                onClick={handleCancelBooking}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-sm text-cinema-muted hover:text-white transition-colors cursor-pointer disabled:opacity-40"
              >
                {isCancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Hủy giao dịch đặt vé
              </button>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-cinema-muted/80 text-center">
                <ShieldCheck className="w-3.5 h-3.5" />
                Vé điện tử có mã QR hiện ngay trong mục Vé của tôi
              </p>
            </aside>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default CheckoutPage;
