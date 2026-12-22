import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, ReceiptText, Eye, XCircle, Loader2, AlertCircle, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminModal from '../../components/admin/AdminModal';
import { extractApiErrorMessage } from '../../api/client';
import { AdminOrderResponse, listAdminOrders, cancelAdminOrder } from '../../api/admin';
import { formatCurrencyVND, formatVietnamDateTime } from '../../utils/formatters';
import { extractApiErrorMessage } from '../../utils/errors';

const PAGE_SIZE = 20;

export const AdminOrdersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [orderStatus, setOrderStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [page, setPage] = useState(1);
  const [detailOrder, setDetailOrder] = useState<AdminOrderResponse | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<AdminOrderResponse | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    data: orders = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<AdminOrderResponse[]>({
    queryKey: ['admin-orders', q, orderStatus, paymentStatus, page],
    queryFn: () =>
      listAdminOrders({
        q: q.trim() || undefined,
        order_status: orderStatus || undefined,
        payment_status: paymentStatus || undefined,
        page,
        page_size: PAGE_SIZE,
      }),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelAdminOrder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      setConfirmCancel(null);
      setActionError(null);
    },
    onError: (err: unknown) =>
      setActionError(extractApiErrorMessage(err, 'Không thể hủy đơn hàng này.')),
  });

  return (
    <AdminLayout
      title="Quản lý Đơn hàng"
      subtitle="Tra cứu hóa đơn đặt vé, kiểm tra trạng thái thanh toán và hủy đơn chưa thanh toán."
    >
      {actionError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Filters */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo mã đơn hoặc email..."
            className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 pl-10 pr-4 py-2.5 text-sm text-white"
          />
        </div>
        <select
          value={orderStatus}
          onChange={(e) => {
            setOrderStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả trạng thái đơn</option>
          <option value="confirmed">confirmed</option>
          <option value="pending_payment">pending_payment</option>
          <option value="cancelled">cancelled</option>
          <option value="expired">expired</option>
        </select>
        <select
          value={paymentStatus}
          onChange={(e) => {
            setPaymentStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả thanh toán</option>
          <option value="paid">paid</option>
          <option value="pending">pending</option>
          <option value="failed">failed</option>
          <option value="refunded">refunded</option>
        </select>
      </section>

      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
            <span className="text-sm text-cinema-muted">Đang tải danh sách đơn hàng...</span>
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-6 text-center space-y-3">
            <AlertCircle className="mx-auto h-9 w-9 text-red-400" />
            <p className="text-sm font-bold text-red-200">Không thể tải danh sách đơn hàng.</p>
            <p className="text-xs text-red-300/90 max-w-lg mx-auto">
              {extractApiErrorMessage(
                error,
                'Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại.'
              )}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center gap-1.5 rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand/90"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Thử lại
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <ReceiptText className="mx-auto h-9 w-9 text-cinema-subtle" />
            <p className="text-sm text-cinema-muted">Không có đơn hàng nào khớp bộ lọc.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                <tr>
                  <th className="py-3 pr-4">Mã đơn</th>
                  <th className="py-3 pr-4">Khách hàng</th>
                  <th className="py-3 pr-4">Phim & Ghế</th>
                  <th className="py-3 pr-4">Tổng tiền</th>
                  <th className="py-3 pr-4">Đơn hàng / Thanh toán</th>
                  <th className="py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cinema-border/60">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3.5 pr-4 font-mono text-xs font-extrabold text-accent-gold whitespace-nowrap">
                      #{o.order_code}
                    </td>
                    <td className="py-3.5 pr-4 text-xs">
                      <p className="font-semibold text-white">{o.user_full_name || 'Khách hàng'}</p>
                      <p className="text-cinema-muted">{o.user_email || '—'}</p>
                    </td>
                    <td className="py-3.5 pr-4 text-xs">
                      <p className="font-semibold text-white">{o.movie_title || 'CineGo'}</p>
                      <p className="text-cinema-muted">
                        Ghế: {(o.seat_labels || []).join(', ') || o.seat_ids.length}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 text-xs font-extrabold text-white whitespace-nowrap">
                      {formatCurrencyVND(o.total)}
                    </td>
                    <td className="py-3.5 pr-4 text-xs">
                      <span className="font-semibold text-white">{o.order_status}</span>
                      <span className="text-cinema-muted"> · {o.payment_status}</span>
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setDetailOrder(o)}
                        className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Chi tiết
                      </button>
                      {o.order_status === 'pending_payment' && (
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(o)}
                          className="inline-flex items-center gap-1 rounded-btn border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Hủy đơn
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <div className="flex items-center justify-between border-t border-cinema-border pt-4 text-xs text-cinema-muted">
              <span>
                Trang <strong className="text-white">{page}</strong> · Hiển thị{' '}
                <strong className="text-white">{orders.length}</strong> đơn hàng
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-dark px-3 py-1.5 font-semibold text-white hover:border-brand disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Trước
                </button>
                <button
                  type="button"
                  disabled={orders.length < PAGE_SIZE}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-dark px-3 py-1.5 font-semibold text-white hover:border-brand disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Sau
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Detail Modal */}
      <AdminModal
        isOpen={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={detailOrder ? `Chi tiết đơn #${detailOrder.order_code}` : ''}
        maxWidthClass="max-w-lg"
        footer={
          <button
            type="button"
            onClick={() => setDetailOrder(null)}
            className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
          >
            Đóng
          </button>
        }
      >
        {detailOrder && (
          <>
            <div className="space-y-2 text-xs text-cinema-muted">
              <p>
                Khách hàng: <strong className="text-white">{detailOrder.user_full_name}</strong> (
                {detailOrder.user_email})
              </p>
              <p>
                Phim: <strong className="text-white">{detailOrder.movie_title}</strong> ·{' '}
                {detailOrder.cinema_name} ({detailOrder.hall_name})
              </p>
              <p>
                Suất chiếu:{' '}
                <strong className="text-white">
                  {detailOrder.showtime_start_at
                    ? formatVietnamDateTime(detailOrder.showtime_start_at)
                    : '—'}
                </strong>
              </p>
              <p>
                Ghế:{' '}
                <strong className="text-white">
                  {(detailOrder.seat_labels || []).join(', ') || detailOrder.seat_ids.length}
                </strong>
              </p>
            </div>
            <div className="rounded-xl border border-cinema-border bg-cinema-dark/70 p-3.5 space-y-1.5 text-xs">
              {detailOrder.items.map((item) => (
                <div key={item.id} className="flex justify-between text-cinema-text">
                  <span>
                    [{item.item_type}] {item.item_name || item.ref_id} × {item.quantity}
                  </span>
                  <span className="font-semibold">{formatCurrencyVND(item.amount)}</span>
                </div>
              ))}
              <div className="border-t border-cinema-border pt-2 flex justify-between text-sm font-extrabold text-white">
                <span>Tổng cộng (Giảm {formatCurrencyVND(detailOrder.discount)})</span>
                <span className="text-accent-gold">{formatCurrencyVND(detailOrder.total)}</span>
              </div>
            </div>
          </>
        )}
      </AdminModal>

      {/* Cancel Confirm */}
      <AdminModal
        isOpen={Boolean(confirmCancel)}
        onClose={() => setConfirmCancel(null)}
        title="Xác nhận hủy đơn hàng"
        maxWidthClass="max-w-md"
        footer={
          confirmCancel && (
            <>
              <button
                type="button"
                onClick={() => setConfirmCancel(null)}
                className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(confirmCancel.id)}
                className="rounded-btn bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60"
              >
                Xác nhận hủy
              </button>
            </>
          )
        }
      >
        {confirmCancel && (
          <p className="text-sm text-cinema-muted">
            Hủy đơn <strong className="text-white">#{confirmCancel.order_code}</strong> và giải phóng toàn bộ ghế đang giữ?
          </p>
        )}
      </AdminModal>
    </AdminLayout>
  );
};

export default AdminOrdersPage;
