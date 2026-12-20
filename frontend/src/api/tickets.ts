import apiClient from './client';
import { ShowtimeOut } from '../types/movie';

export interface TicketItem {
  ticket_code: string;
  status: string;
  movie_title: string;
  cinema_name: string;
  hall_name: string;
  start_at: string;
  seat_label: string;
  qr_token: string;
  checked_in_at: string | null;
  poster_url?: string | null;
  seat_type?: string | null;
}

export type TicketOut = TicketItem;

export interface CheckInResponse {
  result: 'checked_in' | 'already_used';
  ticket_code: string;
  movie_title: string;
  showtime_start: string;
  seat_label: string;
  checked_in_at: string;
}

export async function getMyTickets(page = 1, pageSize = 50): Promise<TicketItem[]> {
  const { data } = await apiClient.get<TicketItem[]>('/tickets', {
    params: { page, page_size: pageSize },
  });
  return data || [];
}

export async function getTicketDetail(ticketCode: string): Promise<TicketItem> {
  const { data } = await apiClient.get<TicketItem>(`/tickets/${encodeURIComponent(ticketCode)}`);
  return data;
}

export async function checkInTicket(
  qrToken: string,
  showtimeId?: string | null
): Promise<CheckInResponse> {
  const body: Record<string, unknown> = { qr_token: qrToken.trim() };
  if (showtimeId) {
    body.showtime_id = showtimeId;
  }
  const { data } = await apiClient.post<CheckInResponse>('/staff/check-in', body);
  return data;
}

export async function listStaffShowtimes(): Promise<ShowtimeOut[]> {
  const { data } = await apiClient.get<ShowtimeOut[]>('/staff/showtimes');
  return data || [];
}

