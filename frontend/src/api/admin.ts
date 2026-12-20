import apiClient from './client';
import { CinemaOut, MovieOut } from '../types/movie';
import { UserPublic } from '../types/auth';
import { OrderResponse } from './orders';
import { PublicVoucher } from './catalog';

export interface TopMoviePoint {
  movie_id: string;
  movie_title: string;
  revenue: number;
  tickets_sold: number;
}

export interface ShowtimeOccupancyPoint {
  showtime_id: string;
  movie_title: string;
  cinema_name: string;
  hall_name: string;
  start_at: string;
  tickets_sold: number;
  capacity: number;
  occupancy_rate: number;
}

export interface DailyRevenuePoint {
  date: string;
  revenue: number;
  paid_orders: number;
}

export interface AdminDashboardResponse {
  revenue: number;
  tickets_sold: number;
  paid_orders: number;
  occupancy_rate: number;
  revenue_by_day: DailyRevenuePoint[];
  top_movies: TopMoviePoint[];
  showtime_occupancy: ShowtimeOccupancyPoint[];
}

export interface AdminHall {
  id: string;
  cinema_id: string;
  name: string;
  hall_type: string;
  rows_count: number;
  columns_count: number;
  status: 'active' | 'inactive' | string;
}

export interface AdminCinemaWithHalls {
  id: string;
  name: string;
  address: string;
  status: 'active' | 'inactive' | string;
  halls: AdminHall[];
}

export interface AdminSeat {
  id: string;
  hall_id: string;
  row_label: string;
  seat_number: number;
  seat_type: 'standard' | 'vip' | 'couple' | 'accessible';
  price_modifier: number;
  status: 'active' | 'inactive';
}

export interface AdminShowtime {
  id: string;
  movie_id: string;
  movie_title: string;
  cinema_id: string;
  cinema_name: string;
  hall_id: string;
  hall_name: string;
  start_at: string;
  end_at: string;
  base_price: number;
  language: string | null;
  status: 'scheduled' | 'cancelled' | 'completed' | string;
  sold_seats: number;
  capacity: number;
}

export interface AdminFoodItem {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  image_url: string | null;
  status: 'active' | 'inactive';
}

export async function getAdminDashboard(params?: {
  date_from?: string;
  date_to?: string;
  movie_id?: string;
  cinema_id?: string;
}): Promise<AdminDashboardResponse> {
  const { data } = await apiClient.get<AdminDashboardResponse>('/admin/dashboard', { params });
  return {
    revenue: Number(data.revenue),
    tickets_sold: Number(data.tickets_sold),
    paid_orders: Number(data.paid_orders),
    occupancy_rate: Number(data.occupancy_rate),
    revenue_by_day: (data.revenue_by_day || []).map((d) => ({
      date: d.date,
      revenue: Number(d.revenue),
      paid_orders: Number(d.paid_orders),
    })),
    top_movies: (data.top_movies || []).map((m) => ({
      ...m,
      revenue: Number(m.revenue),
      tickets_sold: Number(m.tickets_sold),
    })),
    showtime_occupancy: (data.showtime_occupancy || []).map((s) => ({
      ...s,
      tickets_sold: Number(s.tickets_sold),
      capacity: Number(s.capacity),
      occupancy_rate: Number(s.occupancy_rate),
    })),
  };
}

export async function listAdminMovies(params?: {
  q?: string;
  status?: string;
  page?: number;
  page_size?: number;
}): Promise<{ items: MovieOut[]; total: number; page: number; page_size: number }> {
  const { data } = await apiClient.get('/admin/movies', { params });
  return data;
}

export async function createAdminMovie(payload: {
  title: string;
  description?: string | null;
  director?: string | null;
  casts?: string | null;
  genre?: string | null;
  duration_minutes: number;
  language?: string | null;
  age_rating?: string | null;
  trailer_url?: string | null;
  poster_url?: string | null;
  status: 'now_showing' | 'coming_soon' | 'inactive';
}): Promise<MovieOut> {
  const { data } = await apiClient.post<MovieOut>('/admin/movies', payload);
  return data;
}

export async function updateAdminMovie(
  movieId: string,
  payload: Partial<{
    title: string;
    description: string | null;
    director: string | null;
    casts: string | null;
    genre: string | null;
    duration_minutes: number;
    language: string | null;
    age_rating: string | null;
    trailer_url: string | null;
    poster_url: string | null;
    status: 'now_showing' | 'coming_soon' | 'inactive';
  }>
): Promise<MovieOut> {
  const { data } = await apiClient.patch<MovieOut>(`/admin/movies/${movieId}`, payload);
  return data;
}

export async function deactivateAdminMovie(movieId: string): Promise<void> {
  await apiClient.delete(`/admin/movies/${movieId}`);
}

export async function listAdminCinemas(): Promise<AdminCinemaWithHalls[]> {
  const { data } = await apiClient.get<AdminCinemaWithHalls[]>('/admin/cinemas');
  return data || [];
}

export async function createAdminCinema(payload: { name: string; address: string }): Promise<CinemaOut> {
  const { data } = await apiClient.post<CinemaOut>('/admin/cinemas', payload);
  return data;
}

export async function updateAdminCinema(
  cinemaId: string,
  payload: { name?: string; address?: string; status?: 'active' | 'inactive' }
): Promise<CinemaOut> {
  const { data } = await apiClient.patch<CinemaOut>(`/admin/cinemas/${cinemaId}`, payload);
  return data;
}

export async function createAdminHall(payload: {
  cinema_id: string;
  name: string;
  hall_type: string;
  rows_count: number;
  columns_count: number;
}): Promise<AdminHall> {
  const { data } = await apiClient.post<AdminHall>('/admin/halls', payload);
  return data;
}

export async function updateAdminHall(
  hallId: string,
  payload: Partial<Pick<AdminHall, 'name' | 'hall_type' | 'rows_count' | 'columns_count'>>
): Promise<AdminHall> {
  const { data } = await apiClient.patch<AdminHall>(`/admin/halls/${hallId}`, payload);
  return data;
}

export async function updateAdminHallStatus(
  hallId: string,
  status: 'active' | 'inactive'
): Promise<{ id: string; status: string }> {
  const { data } = await apiClient.patch(`/admin/halls/${hallId}/status`, { status });
  return data;
}

export async function listAdminHallSeats(hallId: string): Promise<AdminSeat[]> {
  const { data } = await apiClient.get<AdminSeat[]>(`/admin/halls/${hallId}/seats`);
  return (data || []).map((s) => ({ ...s, price_modifier: Number(s.price_modifier) }));
}

export async function createAdminHallSeatLayout(
  hallId: string,
  seats: Array<{
    row_label: string;
    seat_number: number;
    seat_type: 'standard' | 'vip' | 'couple' | 'accessible';
    price_modifier: number;
  }>,
  dimensions?: { rows_count: number; columns_count: number }
): Promise<{
  hall_id: string;
  created_seats: number;
  updated_seats?: number;
  deactivated_seats?: number;
}> {
  const { data } = await apiClient.put(`/admin/halls/${hallId}/seats`, { seats, ...dimensions });
  return data;
}

export async function updateAdminSeat(
  seatId: string,
  payload: {
    seat_type?: 'standard' | 'vip' | 'couple' | 'accessible';
    price_modifier?: number;
    status?: 'active' | 'inactive';
  }
): Promise<AdminSeat> {
  const { data } = await apiClient.patch<AdminSeat>(`/admin/seats/${seatId}`, payload);
  return { ...data, price_modifier: Number(data.price_modifier) };
}

export async function listAdminShowtimes(params?: {
  movie_id?: string;
  cinema_id?: string;
  hall_id?: string;
  status?: string;
}): Promise<AdminShowtime[]> {
  const { data } = await apiClient.get<AdminShowtime[]>('/admin/showtimes', { params });
  return (data || []).map((st) => ({ ...st, base_price: Number(st.base_price) }));
}

export async function createAdminShowtime(payload: {
  movie_id: string;
  hall_id: string;
  start_at: string;
  end_at: string;
  base_price: number;
  language?: string | null;
}): Promise<AdminShowtime> {
  const { data } = await apiClient.post('/admin/showtimes', payload);
  return data;
}

export async function updateAdminShowtime(
  showtimeId: string,
  payload: Partial<{
    movie_id: string;
    hall_id: string;
    start_at: string;
    end_at: string;
    base_price: number;
    language: string | null;
    status: 'scheduled' | 'cancelled' | 'completed';
  }>
): Promise<AdminShowtime> {
  const { data } = await apiClient.patch<AdminShowtime>(`/admin/showtimes/${showtimeId}`, payload);
  return { ...data, base_price: Number(data.base_price) };
}

export async function cancelAdminShowtime(showtimeId: string): Promise<void> {
  await apiClient.patch(`/admin/showtimes/${showtimeId}/cancel`);
}

export async function listAdminFood(): Promise<AdminFoodItem[]> {
  const { data } = await apiClient.get<AdminFoodItem[]>('/admin/food');
  return (data || []).map((f) => ({ ...f, price: Number(f.price) }));
}

export async function createAdminFood(payload: {
  name: string;
  category: string;
  price: number;
  stock: number;
  image_url?: string | null;
  status: 'active' | 'inactive';
}): Promise<AdminFoodItem> {
  const { data } = await apiClient.post<AdminFoodItem>('/admin/food', payload);
  return { ...data, price: Number(data.price) };
}

export async function updateAdminFood(
  foodId: string,
  payload: Partial<{
    name: string;
    category: string;
    price: number;
    stock: number;
    image_url: string | null;
    status: 'active' | 'inactive';
  }>
): Promise<AdminFoodItem> {
  const { data } = await apiClient.patch<AdminFoodItem>(`/admin/food/${foodId}`, payload);
  return { ...data, price: Number(data.price) };
}

export async function listAdminVouchers(): Promise<PublicVoucher[]> {
  const { data } = await apiClient.get<PublicVoucher[]>('/admin/vouchers');
  return (data || []).map((v) => ({
    ...v,
    value: Number(v.value),
    min_order: Number(v.min_order),
    max_discount: Number(v.max_discount),
  }));
}

export async function createAdminVoucher(payload: {
  code: string;
  voucher_type: 'fixed' | 'percent';
  value: number;
  min_order: number;
  max_discount: number;
  starts_at?: string | null;
  ends_at?: string | null;
  usage_limit?: number | null;
  status: 'active' | 'inactive';
}): Promise<PublicVoucher> {
  const { data } = await apiClient.post<PublicVoucher>('/admin/vouchers', payload);
  return data;
}

export async function updateAdminVoucher(
  voucherId: string,
  payload: Partial<{
    value: number;
    min_order: number;
    max_discount: number;
    starts_at: string | null;
    ends_at: string | null;
    usage_limit: number | null;
    status: 'active' | 'inactive';
  }>
): Promise<PublicVoucher> {
  const { data } = await apiClient.patch<PublicVoucher>(`/admin/vouchers/${voucherId}`, payload);
  return data;
}

export type AdminOrderResponse = Omit<OrderResponse, 'ticket_codes'>;

export async function listAdminOrders(params?: {
  q?: string;
  order_status?: string;
  payment_status?: string;
  page?: number;
  page_size?: number;
}): Promise<AdminOrderResponse[]> {
  const { data } = await apiClient.get<AdminOrderResponse[]>('/admin/orders', { params });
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

export async function cancelAdminOrder(orderId: string): Promise<void> {
  await apiClient.patch(`/admin/orders/${orderId}/cancel`);
}

export async function listAdminUsers(params?: {
  q?: string;
  role?: string;
  status?: string;
  page?: number;
  page_size?: number;
}): Promise<UserPublic[]> {
  const { data } = await apiClient.get<UserPublic[]>('/admin/users', { params });
  return data || [];
}

export async function updateAdminUser(
  userId: string,
  payload: { role?: 'customer' | 'staff' | 'admin'; status?: 'active' | 'inactive' | 'locked' }
): Promise<UserPublic> {
  const { data } = await apiClient.patch<UserPublic>(`/admin/users/${userId}`, payload);
  return data;
}
