import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  User,
  Mail,
  Phone,
  Lock,
  ReceiptText,
  Ticket,
  CheckCircle2,
  AlertCircle,
  Loader2,
  XCircle,
  Calendar,
  MapPin,
  Armchair,
  UtensilsCrossed,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import { readStoredAccessToken, useAuthStore } from '../store/authStore';
import { updateProfile } from '../api/auth';
import { listMyOrders, cancelOrder, OrderResponse } from '../api/orders';
import { clearCustomerQueryCache, myOrdersQueryKey } from '../utils/customerCache';
import { formatCurrencyVND, formatVietnamDateTime } from '../utils/formatters';

const ORDER_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  confirmed: {
    label: 'Đã xác nhận',
    cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  pending_payment: {
    label: 'Chờ thanh toán',
    cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  cancelled: {
    label: 'Đã hủy',
    cls: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
  },
  expired: {
    label: 'Hết hạn',
    cls: 'border-red-500/40 bg-red-500/15 text-red-300',
  },
};

const PAYMENT_STATUS_BADGE: Record<string, string> = {
  paid: 'Đã thanh toán',
  pending: 'Chưa thanh toán',
  failed: 'Thanh toán thất bại',
  refunded: 'Đã hoàn tiền',
};

const PHONE_PATTERN = /^\+?[\d\s\-().]{8,20}$/;

function isValidOptionalPhone(raw: string): boolean {
  const cleaned = raw.trim();
  if (!cleaned) return true;
  const digits = cleaned.replace(/\D/g, '');
  return PHONE_PATTERN.test(cleaned) && digits.length >= 8 && digits.length <= 15;
}

function extractProfileErrorMessage(err: any, fallback: string): string {
  const rawDetail = err?.response?.data?.detail;
  let message = fallback;
  if (typeof rawDetail === 'string' && rawDetail.trim()) {
    message = rawDetail;
  } else if (typeof err?.message === 'string' && err.message.trim()) {
    message = err.message;
  }

  if (message.includes('Current password is incorrect')) {
    return 'Mật khẩu hiện tại không đúng.';
  }
  if (message.includes('Invalid phone number format')) {
    return 'Số điện thoại không hợp lệ. Vui lòng nhập 8–15 chữ số (có thể bắt đầu bằng +).';
  }
  return message;
}

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'orders' ? 'orders' : 'profile';
  const [activeTab, setActiveTab] = useState<'profile' | 'orders'>(initialTab);

  const user = useAuthStore((s) => s.user);
  const userId = user?.id ?? null;
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const prevUserIdRef = useRef<string | null>(userId);
  const saveRequestIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Reset account-owned form fields and transient notices whenever the active account changes
  // (e.g., cross-tab rehydration adopting another user).
  useEffect(() => {
    if (prevUserIdRef.current === userId) return;
    prevUserIdRef.current = userId;
    saveRequestIdRef.current += 1;
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setFormError(null);
    setFormSuccess(null);
    setIsSaving(false);
    setOrderNotice(null);
    setCancellingId(null);
  }, [userId, user?.full_name, user?.phone]);

  const {
    data: orders = [],
    isLoading: isOrdersLoading,
    isError: isOrdersError,
    refetch: refetchOrders,
  } = useQuery({
    queryKey: myOrdersQueryKey(userId, 1, 50),
    queryFn: () => listMyOrders(1, 50),
    enabled: Boolean(userId && activeTab === 'orders'),
  });

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) => cancelOrder(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });

  const switchTab = (tab: 'profile' | 'orders') => {
    setActiveTab(tab);
    setSearchParams(tab === 'orders' ? { tab: 'orders' } : {});
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!fullName.trim()) {
      setFormError('Họ và tên không được để trống.');
      return;
    }

    if (!isValidOptionalPhone(phone)) {
      setFormError('Số điện thoại không hợp lệ. Vui lòng nhập 8–15 chữ số (có thể bắt đầu bằng +).');
      return;
    }

    const changingPassword = Boolean(currentPassword || newPassword || confirmPassword);
    if (changingPassword) {
      if (!currentPassword) {
        setFormError('Vui lòng nhập mật khẩu hiện tại để đổi mật khẩu.');
        return;
      }
      if (newPassword.length < 8) {
        setFormError('Mật khẩu mới phải có ít nhất 8 ký tự.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setFormError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }

    const { access_token: initiatingToken, user: initiatingUser } = useAuthStore.getState();
    const initiatingUserId = initiatingUser?.id ?? null;
    if (!initiatingToken || !initiatingUserId) {
      setFormError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      return;
    }

    if (readStoredAccessToken() !== initiatingToken) {
      void useAuthStore.persist?.rehydrate?.();
      return;
    }

    const requestId = ++saveRequestIdRef.current;
    const isStillInitiatingSession = () => {
      const current = useAuthStore.getState();
      return (
        current.access_token === initiatingToken &&
        current.user?.id === initiatingUserId &&
        readStoredAccessToken() === initiatingToken
      );
    };

    setIsSaving(true);
    try {
      const payload: Record<string, string | null | undefined> = {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
      };
      if (changingPassword) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
        payload.new_password_confirmation = confirmPassword;
      }

      const updated = await updateProfile(payload, initiatingToken);
      if (!isStillInitiatingSession() || updated.id !== initiatingUserId) {
        // Another tab signed into a different account or logged out while the save was in flight.
        if (readStoredAccessToken() !== initiatingToken) {
          void useAuthStore.persist?.rehydrate?.();
        }
        return;
      }

      setUser(updated, initiatingToken);

      if (changingPassword) {
        clearCustomerQueryCache(queryClient);
        logout({ passwordChanged: true });
        if (mountedRef.current) {
          navigate('/login?reset=1', { replace: true });
        }
        return;
      }

      if (mountedRef.current && saveRequestIdRef.current === requestId) {
        setFormSuccess('Đã cập nhật thông tin hồ sơ thành công.');
      }
    } catch (err: any) {
      if (!isStillInitiatingSession()) {
        if (readStoredAccessToken() !== initiatingToken) {
          void useAuthStore.persist?.rehydrate?.();
        }
        return;
      }
      if (mountedRef.current && saveRequestIdRef.current === requestId) {
        setFormError(
          extractProfileErrorMessage(err, 'Không thể cập nhật hồ sơ. Vui lòng kiểm tra lại.')
        );
      }
    } finally {
      if (mountedRef.current && saveRequestIdRef.current === requestId) {
        setIsSaving(false);
      }
    }
  };

  const handleCancelOrder = async (order: OrderResponse) => {
    const initiatingUserId = useAuthStore.getState().user?.id ?? null;
    setOrderNotice(null);
    setCancellingId(order.id);
    try {
      await cancelMutation.mutateAsync(order.id);
      if (mountedRef.current && useAuthStore.getState().user?.id === initiatingUserId) {
        setOrderNotice('Đã hủy đơn đặt vé và giải phóng ghế thành công.');
      }
    } catch (err: any) {
      if (mountedRef.current && useAuthStore.getState().user?.id === initiatingUserId) {
        setOrderNotice(extractProfileErrorMessage(err, 'Không thể hủy đơn hàng này.'));
      }
    } finally {
      if (mountedRef.current && useAuthStore.getState().user?.id === initiatingUserId) {
        setCancellingId(null);
      }
    }
  };

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.85, starOpacity: 0.8 }}
        shootingStars={{ count: 4, angle: 32 }}
        cursorGlow={{ redOpacity: 0.07, indigoOpacity: 0.06, size: 500, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 py-10">
        {/* Header Card */}
        <div className="mb-8 rounded-2xl border border-cinema-border bg-cinema-surface/80 backdrop-blur-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/20 border border-brand/35 text-xl font-extrabold text-brand">
              {user?.full_name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white">{user?.full_name || 'Thành viên'}</h1>
                <span className="rounded-full border border-cinema-border bg-cinema-cardElevated px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-accent-gold">
                  {user?.role || 'customer'}
                </span>
              </div>
              <p className="text-sm text-cinema-muted mt-0.5">{user?.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-cinema-border bg-cinema-dark/70 p-1">
            <button
              type="button"
              onClick={() => switchTab('profile')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'profile'
                  ? 'bg-brand text-white shadow'
                  : 'text-cinema-muted hover:text-white'
              }`}
            >
              <User className="h-4 w-4" />
              Hồ sơ & Mật khẩu
            </button>
            <button
              type="button"
              onClick={() => switchTab('orders')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'orders'
                  ? 'bg-brand text-white shadow'
                  : 'text-cinema-muted hover:text-white'
              }`}
            >
              <ReceiptText className="h-4 w-4" />
              Lịch sử đơn hàng
            </button>
          </div>
        </div>

        {activeTab === 'profile' ? (
          <form
            onSubmit={handleProfileSave}
            className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-6 sm:p-8 space-y-6"
          >
            <div>
              <h2 className="text-lg font-bold text-white">Thông tin cá nhân</h2>
              <p className="text-sm text-cinema-muted mt-1">
                Cập nhật tên hiển thị, số điện thoại liên hệ hoặc đổi mật khẩu tài khoản.
              </p>
            </div>

            {formError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200">
                <AlertCircle className="h-5 w-5 shrink-0 text-red-400 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm text-emerald-100">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
                <span>{formSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-semibold text-cinema-text mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
                  <input
                    type="email"
                    value={user?.email || ''}
                    disabled
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark/40 pl-10 pr-4 py-2.5 text-sm text-cinema-muted cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-fullname" className="block text-sm font-semibold text-cinema-text mb-1.5">
                  Họ và tên
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
                  <input
                    id="profile-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 pl-10 pr-4 py-2.5 text-sm text-white focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-phone" className="block text-sm font-semibold text-cinema-text mb-1.5">
                  Số điện thoại
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
                  <input
                    id="profile-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="090xxxxxxx"
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 pl-10 pr-4 py-2.5 text-sm text-white focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-cinema-border pt-6 space-y-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Lock className="h-4 w-4 text-brand" />
                  Đổi mật khẩu (Tùy chọn)
                </h3>
                <p className="text-xs text-cinema-muted mt-1">
                  Bỏ trống nếu bạn chỉ muốn cập nhật họ tên hoặc số điện thoại. Khi đổi mật khẩu, bạn sẽ được yêu cầu đăng nhập lại.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="profile-curr-pw" className="block text-xs font-semibold text-cinema-muted mb-1.5">
                    Mật khẩu hiện tại
                  </label>
                  <input
                    id="profile-curr-pw"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-new-pw" className="block text-xs font-semibold text-cinema-muted mb-1.5">
                    Mật khẩu mới
                  </label>
                  <input
                    id="profile-new-pw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 8 ký tự"
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-confirm-pw" className="block text-xs font-semibold text-cinema-muted mb-1.5">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    id="profile-confirm-pw"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white focus:border-brand focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-btn bg-brand px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand/90 disabled:opacity-60 transition"
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                Lưu thay đổi
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {orderNotice && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
                {orderNotice}
              </div>
            )}

            {isOrdersLoading ? (
              <div className="flex items-center justify-center py-16 rounded-2xl border border-cinema-border bg-cinema-surface/70">
                <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
                <span className="text-sm text-cinema-muted">Đang tải lịch sử đơn hàng...</span>
              </div>
            ) : isOrdersError ? (
              <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center space-y-3">
                <p className="text-sm text-red-200">Không thể tải lịch sử đơn hàng.</p>
                <button
                  type="button"
                  onClick={() => refetchOrders()}
                  className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white"
                >
                  Thử lại
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl border border-cinema-border bg-cinema-surface/75 p-10 text-center space-y-4">
                <ReceiptText className="mx-auto h-10 w-10 text-cinema-subtle" />
                <div>
                  <p className="text-base font-bold text-white">Bạn chưa có đơn đặt vé nào</p>
                  <p className="text-sm text-cinema-muted mt-1">
                    Khám phá phim đang chiếu và đặt vé ngay để tích lũy lịch sử tại đây.
                  </p>
                </div>
                <Link
                  to="/"
                  className="inline-flex items-center rounded-btn bg-brand px-5 py-2.5 text-sm font-bold text-white hover:bg-brand/90"
                >
                  Khám phá phim
                </Link>
              </div>
            ) : (
              orders.map((order) => {
                const badge = ORDER_STATUS_BADGE[order.order_status] || {
                  label: order.order_status,
                  cls: 'border-cinema-border bg-cinema-card text-cinema-muted',
                };
                const foodItems = (order.items || []).filter((i) => i.item_type === 'food');

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-cinema-border/70 pb-4">
                      <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-mono text-sm font-bold text-accent-gold">
                            #{order.order_code}
                          </span>
                          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="text-xs text-cinema-muted">
                            ({PAYMENT_STATUS_BADGE[order.payment_status] || order.payment_status})
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-lg font-extrabold text-white">
                          {order.movie_title || 'Suất chiếu CineGo'}
                        </h3>
                      </div>

                      <div className="text-right">
                        <p className="text-xs text-cinema-muted">Tổng thanh toán</p>
                        <p className="text-xl font-extrabold text-white">
                          {formatCurrencyVND(order.total)}
                        </p>
                        {order.discount > 0 && (
                          <p className="text-xs text-emerald-400">
                            Đã giảm {formatCurrencyVND(order.discount)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm text-cinema-muted">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-brand shrink-0" />
                        <span>
                          {order.cinema_name || 'Rạp CineGo'}
                          {order.hall_name ? ` · ${order.hall_name}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-brand shrink-0" />
                        <span>
                          {order.showtime_start_at
                            ? formatVietnamDateTime(order.showtime_start_at)
                            : formatVietnamDateTime(order.created_at)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Armchair className="h-4 w-4 text-brand shrink-0" />
                        <span>
                          Ghế: <strong className="text-white">{(order.seat_labels || []).join(', ') || order.seat_ids.length}</strong>
                        </span>
                      </div>
                    </div>

                    {foodItems.length > 0 && (
                      <div className="rounded-xl bg-cinema-dark/60 border border-cinema-border/70 px-3.5 py-2.5 text-xs text-cinema-muted flex flex-wrap items-center gap-2">
                        <UtensilsCrossed className="h-3.5 w-3.5 text-accent-gold" />
                        <span>Bắp nước:</span>
                        {foodItems.map((item) => (
                          <span
                            key={item.id}
                            className="rounded-md bg-cinema-cardElevated px-2 py-0.5 text-white font-medium"
                          >
                            {item.quantity}x {item.item_name || 'Combo'}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-xs text-cinema-subtle">
                        Tạo lúc: {formatVietnamDateTime(order.created_at)}
                      </span>
                      <div className="flex items-center gap-2.5">
                        {order.order_status === 'confirmed' && (
                          <Link
                            to="/tickets"
                            className="inline-flex items-center gap-1.5 rounded-btn bg-emerald-600/20 border border-emerald-500/40 px-3.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-600/30 transition"
                          >
                            <Ticket className="h-3.5 w-3.5" />
                            Xem vé QR
                          </Link>
                        )}
                        {order.order_status === 'pending_payment' && (
                          <button
                            type="button"
                            disabled={cancellingId === order.id}
                            onClick={() => handleCancelOrder(order)}
                            className="inline-flex items-center gap-1.5 rounded-btn border border-red-500/40 bg-red-500/10 px-3.5 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/20 disabled:opacity-50 transition"
                          >
                            {cancellingId === order.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            Hủy đơn
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

export default ProfilePage;
