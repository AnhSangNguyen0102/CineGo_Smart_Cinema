import apiClient from './client';

export interface FoodItem {
  id: string;
  name: string;
  category: string;
  price: number;
  image_url: string | null;
}

export interface FoodQuantity {
  food_item_id: string;
  quantity: number;
}

export interface OrderCreatePayload {
  showtime_id: string;
  seat_ids: string[];
  food_items?: FoodQuantity[];
  voucher_code?: string;
}

export interface OrderItemResponse {
  id: string;
  item_type: string;
  ref_id: string;
  item_name?: string | null;
  quantity: number;
  unit_price: number;
  amount: number;
}

export interface OrderResponse {
  id: string;
  order_code: string;
  showtime_id: string;
  movie_title?: string | null;
  cinema_name?: string | null;
  hall_name?: string | null;
  showtime_start_at?: string | null;
  subtotal: number;
  discount: number;
  total: number;
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
  order_status: 'pending_payment' | 'confirmed' | 'cancelled' | 'expired';
  created_at: string;
  items: OrderItemResponse[];
  seat_ids: string[];
  seat_labels?: string[];
  user_email?: string | null;
  user_full_name?: string | null;
}

export interface PaymentPayload {
  idempotency_key: string;
  payment_method: 'mock_card' | 'mock_wallet' | 'mock_cash';
  simulated_result: 'succeeded' | 'failed';
}

export interface PaymentResponse {
  payment_id: string;
  order_id: string;
  status: 'succeeded' | 'failed';
  amount: number;
  ticket_codes: string[];
  qr_tokens: string[];
}

/**
 * Fetch available concessions (food & drinks).
 * Endpoint: GET /api/v1/food
 */
export async function listFood(): Promise<FoodItem[]> {
  const { data } = await apiClient.get<FoodItem[]>('/food');
  return (data || []).map((item) => ({
    ...item,
    price: Number(item.price),
  }));
}

/**
 * Create a new order with held seats, optional food items, and voucher.
 * Endpoint: POST /api/v1/orders
 */
export async function createOrder(payload: OrderCreatePayload): Promise<OrderResponse> {
  const body: Record<string, unknown> = {
    showtime_id: payload.showtime_id,
    seat_ids: payload.seat_ids,
    food_items: payload.food_items || [],
  };
  if (payload.voucher_code) {
    body.voucher_code = payload.voucher_code;
  }

  const { data } = await apiClient.post<OrderResponse>('/orders', body);
  return {
    ...data,
    subtotal: Number(data.subtotal),
    discount: Number(data.discount),
    total: Number(data.total),
    items: (data.items || []).map((item) => ({
      ...item,
      unit_price: Number(item.unit_price),
      amount: Number(item.amount),
    })),
  };
}

export interface VoucherPreview {
  code: string;
  voucher_type: 'fixed' | 'percent';
  discount: number;
}

/**
 * Check a voucher against the current cart subtotal before the order exists.
 * The order recomputes the discount server-side when it is created.
 * Endpoint: POST /api/v1/vouchers/preview (422 when the code cannot be used)
 */
export async function previewVoucher(code: string, subtotal: number): Promise<VoucherPreview> {
  const { data } = await apiClient.post<VoucherPreview>('/vouchers/preview', { code, subtotal });
  return { ...data, discount: Number(data.discount) };
}

/**
 * Retrieve an existing order by ID.
 * Endpoint: GET /api/v1/orders/:orderId
 */
export async function getOrder(orderId: string): Promise<OrderResponse> {
  const { data } = await apiClient.get<OrderResponse>(`/orders/${orderId}`);
  return {
    ...data,
    subtotal: Number(data.subtotal),
    discount: Number(data.discount),
    total: Number(data.total),
    items: (data.items || []).map((item) => ({
      ...item,
      unit_price: Number(item.unit_price),
      amount: Number(item.amount),
    })),
  };
}

/**
 * List current customer's booking orders.
 * Endpoint: GET /api/v1/orders
 */
export async function listMyOrders(page = 1, pageSize = 50): Promise<OrderResponse[]> {
  const { data } = await apiClient.get<OrderResponse[]>('/orders', {
    params: { page, page_size: pageSize },
  });
  return (data || []).map((order) => ({
    ...order,
    subtotal: Number(order.subtotal),
    discount: Number(order.discount),
    total: Number(order.total),
    items: (order.items || []).map((item) => ({
      ...item,
      unit_price: Number(item.unit_price),
      amount: Number(item.amount),
    })),
  }));
}

/**
 * Cancel a pending order and release associated seats.
 * Endpoint: DELETE /api/v1/orders/:orderId
 */
export async function cancelOrder(orderId: string): Promise<void> {
  await apiClient.delete(`/orders/${orderId}`);
}

/**
 * Process payment simulation for an order.
 * Endpoint: POST /api/v1/orders/:orderId/payments
 */
export async function payOrder(
  orderId: string,
  payload: PaymentPayload
): Promise<PaymentResponse> {
  const { data } = await apiClient.post<PaymentResponse>(`/orders/${orderId}/payments`, payload);
  return {
    ...data,
    amount: Number(data.amount),
  };
}
