import type { OrderResponse } from '../api/orders';

export type OrderStatusFilter = 'all' | 'pending_payment' | 'confirmed' | 'cancelled' | 'expired';

export interface StatusMeta {
  label: string;
  className: string;
}

export const ORDER_STATUS_META: Record<OrderResponse['order_status'], StatusMeta> = {
  pending_payment: {
    label: 'Chờ thanh toán',
    className: 'bg-amber-500/20 text-amber-200 border border-amber-400/40',
  },
  confirmed: {
    label: 'Đã xác nhận',
    className: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35',
  },
  cancelled: {
    label: 'Đã hủy',
    className: 'bg-slate-500/20 text-slate-300 border border-slate-500/30',
  },
  expired: {
    label: 'Hết hạn',
    className: 'bg-slate-500/20 text-slate-300 border border-slate-500/30',
  },
};

export const PAYMENT_STATUS_META: Record<OrderResponse['payment_status'], StatusMeta> = {
  pending: {
    label: 'Chưa thanh toán',
    className: 'bg-amber-500/10 text-amber-200 border border-amber-400/25',
  },
  paid: {
    label: 'Đã thanh toán',
    className: 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25',
  },
  failed: {
    label: 'Thanh toán thất bại',
    className: 'bg-red-500/15 text-red-300 border border-red-500/30',
  },
  refunded: {
    label: 'Đã hoàn tiền',
    className: 'bg-sky-500/15 text-sky-300 border border-sky-400/30',
  },
};

export function getOrderStatusMeta(status: string): StatusMeta {
  return (
    ORDER_STATUS_META[status as OrderResponse['order_status']] ?? {
      label: status,
      className: 'bg-slate-500/20 text-slate-300 border border-slate-500/30',
    }
  );
}

export function getPaymentStatusMeta(status: string): StatusMeta {
  return (
    PAYMENT_STATUS_META[status as OrderResponse['payment_status']] ?? {
      label: status,
      className: 'bg-slate-500/15 text-slate-300 border border-slate-500/30',
    }
  );
}

export interface OrderBreakdown {
  seatCount: number;
  foodItemCount: number;
  foodTotal: number;
  seatsTotal: number;
}

function safeNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Compute seat & concession subtotals from an OrderOut payload.
 * Order items returned by the API are concessions; seats make up the remainder of subtotal.
 */
export function computeOrderBreakdown(order: OrderResponse): OrderBreakdown {
  const foodItems = order.items || [];
  const foodTotal = foodItems.reduce((sum, item) => sum + safeNumber(item.amount), 0);
  const foodItemCount = foodItems.reduce((sum, item) => sum + safeNumber(item.quantity), 0);
  const seatsTotal = Math.max(0, safeNumber(order.subtotal) - foodTotal);
  const seatCount = (order.seat_ids || []).length;
  return { seatCount, foodItemCount, foodTotal, seatsTotal };
}

/** Whether a pending order can still be paid or cancelled by the customer. */
export function isOrderActionable(order: OrderResponse): boolean {
  return order.order_status === 'pending_payment' && order.payment_status !== 'paid';
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'idem-' + Math.random().toString(36).substring(2, 15) + '-' + Date.now();
}

/** Vietnamese error copy mapped from FastAPI status codes and details for order actions. */
export function describeOrderActionError(
  err: unknown,
  action: 'cancel' | 'pay' | 'load'
): string {
  const response = (err as { response?: { status?: number; data?: { detail?: unknown } } })
    ?.response;
  if (!response) {
    return action === 'pay'
      ? 'Lỗi kết nối mạng khi thanh toán. Bấm "Thanh toán ngay" để gửi lại an toàn.'
      : 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  }

  const status = response.status;
  const detail = typeof response.data?.detail === 'string' ? response.data.detail : '';
  const lower = detail.toLowerCase();

  if (status === 404) {
    return 'Không tìm thấy đơn hàng này hoặc bạn không có quyền truy cập.';
  }
  if (status === 401) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  }
  if (status === 403) {
    return 'Tài khoản của bạn không có quyền thực hiện thao tác này.';
  }
  if (typeof status === 'number' && status >= 500) {
    return action === 'pay'
      ? 'Máy chủ gặp sự cố khi xử lý thanh toán. Bấm "Thanh toán ngay" để gửi lại an toàn.'
      : 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau giây lát.';
  }
  if (status === 409) {
    if (lower.includes('seat hold expired')) {
      return 'Thời gian giữ ghế đã hết hạn. Vui lòng hủy đơn này và chọn lại ghế.';
    }
    if (lower.includes('paid order cannot be cancelled')) {
      return 'Đơn hàng đã thanh toán không thể hủy tại đây.';
    }
    if (lower.includes('already closed')) {
      return 'Đơn hàng đã đóng trước đó (đã hủy hoặc đã hết hạn).';
    }
    if (lower.includes('not awaiting payment')) {
      return 'Đơn hàng không còn ở trạng thái chờ thanh toán.';
    }
    if (lower.includes('showtime')) {
      return 'Suất chiếu không còn khả dụng để thanh toán.';
    }
    if (lower.includes('seat')) {
      return 'Một hoặc nhiều ghế trong đơn không còn khả dụng.';
    }
    if (lower.includes('voucher')) {
      return 'Mã giảm giá của đơn hàng đã hết lượt sử dụng.';
    }
    if (lower.includes('food')) {
      return 'Một món bắp nước trong đơn đã hết hàng.';
    }
    if (lower.includes('idempotency')) {
      return 'Yêu cầu thanh toán bị trùng lặp. Vui lòng thử lại.';
    }
    if (lower.includes('refresh the order')) {
      return 'Không thể hoàn tất thanh toán. Vui lòng tải lại đơn hàng và thử lại.';
    }
  }

  if (action === 'cancel') {
    return detail || 'Không thể hủy đơn hàng lúc này. Vui lòng thử lại.';
  }
  if (action === 'pay') {
    return detail || 'Thanh toán không thành công. Vui lòng thử lại.';
  }
  return detail || 'Không thể tải thông tin đơn hàng. Vui lòng thử lại.';
}
