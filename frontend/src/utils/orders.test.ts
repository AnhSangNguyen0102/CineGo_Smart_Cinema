import { describe, it, expect } from 'vitest';
import type { OrderResponse } from '../api/orders';
import {
  computeOrderBreakdown,
  describeOrderActionError,
  getOrderStatusMeta,
  getPaymentStatusMeta,
  isOrderActionable,
} from './orders';

const baseOrder: OrderResponse = {
  id: 'order-1',
  order_code: 'CG1122334455667788',
  showtime_id: 'showtime-1',
  subtotal: 290000,
  discount: 30000,
  total: 260000,
  payment_status: 'paid',
  order_status: 'confirmed',
  created_at: '2026-11-22T10:30:00Z',
  items: [
    {
      id: 'item-1',
      item_type: 'food',
      ref_id: 'food-1',
      quantity: 2,
      unit_price: 55000,
      amount: 110000,
    },
  ],
  seat_ids: ['seat-1', 'seat-2'],
};

describe('orders utils', () => {
  it('maps order and payment statuses to Vietnamese labels with safe fallbacks', () => {
    expect(getOrderStatusMeta('pending_payment').label).toBe('Chờ thanh toán');
    expect(getOrderStatusMeta('confirmed').label).toBe('Đã xác nhận');
    expect(getOrderStatusMeta('cancelled').label).toBe('Đã hủy');
    expect(getOrderStatusMeta('expired').label).toBe('Hết hạn');
    expect(getOrderStatusMeta('custom_status').label).toBe('custom_status');

    expect(getPaymentStatusMeta('pending').label).toBe('Chưa thanh toán');
    expect(getPaymentStatusMeta('paid').label).toBe('Đã thanh toán');
    expect(getPaymentStatusMeta('failed').label).toBe('Thanh toán thất bại');
    expect(getPaymentStatusMeta('refunded').label).toBe('Đã hoàn tiền');
    expect(getPaymentStatusMeta('unknown').label).toBe('unknown');
  });

  it('computes seat and concession breakdown accurately', () => {
    expect(computeOrderBreakdown(baseOrder)).toEqual({
      seatCount: 2,
      foodItemCount: 2,
      foodTotal: 110000,
      seatsTotal: 180000,
    });

    expect(
      computeOrderBreakdown({
        ...baseOrder,
        subtotal: 180000,
        items: [],
      })
    ).toEqual({
      seatCount: 2,
      foodItemCount: 0,
      foodTotal: 0,
      seatsTotal: 180000,
    });
  });

  it('determines whether an order is actionable (pending payment and unpaid)', () => {
    expect(
      isOrderActionable({ ...baseOrder, order_status: 'pending_payment', payment_status: 'pending' })
    ).toBe(true);
    expect(
      isOrderActionable({ ...baseOrder, order_status: 'pending_payment', payment_status: 'failed' })
    ).toBe(true);
    expect(
      isOrderActionable({ ...baseOrder, order_status: 'pending_payment', payment_status: 'paid' })
    ).toBe(false);
    expect(isOrderActionable(baseOrder)).toBe(false);
    expect(
      isOrderActionable({ ...baseOrder, order_status: 'cancelled', payment_status: 'pending' })
    ).toBe(false);
    expect(
      isOrderActionable({ ...baseOrder, order_status: 'expired', payment_status: 'pending' })
    ).toBe(false);
  });

  it('maps backend error responses to clear Vietnamese messages', () => {
    expect(describeOrderActionError({}, 'pay')).toContain('Lỗi kết nối mạng');
    expect(describeOrderActionError({}, 'cancel')).toContain('Không kết nối được máy chủ');
    expect(
      describeOrderActionError({ response: { status: 404, data: { detail: 'Order not found' } } }, 'load')
    ).toContain('Không tìm thấy đơn hàng');
    expect(
      describeOrderActionError(
        { response: { status: 409, data: { detail: 'Seat hold expired; cancel the order' } } },
        'pay'
      )
    ).toContain('Thời gian giữ ghế đã hết hạn');
    expect(
      describeOrderActionError(
        { response: { status: 409, data: { detail: 'Order is already closed' } } },
        'cancel'
      )
    ).toContain('Đơn hàng đã đóng trước đó');
    expect(
      describeOrderActionError(
        { response: { status: 409, data: { detail: 'A paid order cannot be cancelled' } } },
        'cancel'
      )
    ).toContain('đã thanh toán không thể hủy');
    expect(
      describeOrderActionError(
        { response: { status: 403, data: { detail: 'Forbidden' } } },
        'pay'
      )
    ).toContain('không có quyền');
    expect(
      describeOrderActionError(
        { response: { status: 503, data: { detail: 'Unavailable' } } },
        'pay'
      )
    ).toContain('gửi lại an toàn');
    expect(
      describeOrderActionError(
        { response: { status: 409, data: { detail: 'Payment could not be completed; refresh the order' } } },
        'pay'
      )
    ).toContain('tải lại đơn hàng');
  });
});
