import apiClient from './client';
import { ShowtimeOut } from '../types/movie';

export interface CheckInResult {
  result: 'checked_in' | 'already_used';
  ticket_code: string;
  movie_title: string;
  showtime_start: string;
  seat_label: string;
  checked_in_at: string;
  cinema_name?: string | null;
  hall_name?: string | null;
  seat_type?: string | null;
}

/** A scanned QR holds a long signed token; anything shorter is treated as a typed ticket code. */
export function toCheckInPayload(
  input: string,
  showtimeId?: string
): ({ qr_token: string } | { ticket_code: string }) & { showtime_id?: string } {
  const value = input.trim();
  const base = value.length >= 50 ? { qr_token: value } : { ticket_code: value.toUpperCase() };
  return showtimeId ? { ...base, showtime_id: showtimeId } : base;
}

export async function listStaffShowtimes(): Promise<ShowtimeOut[]> {
  const { data } = await apiClient.get<ShowtimeOut[]>('/staff/showtimes');
  return data || [];
}

export async function checkInTicket(input: string, showtimeId?: string): Promise<CheckInResult> {
  const { data } = await apiClient.post<CheckInResult>(
    '/staff/check-in',
    toCheckInPayload(input, showtimeId)
  );
  return data;
}

/** Vietnamese message for a refused check-in, from the HTTP status and backend detail. */
export function describeCheckInError(err: unknown): string {
  const response = (err as { response?: { status?: number; data?: { detail?: unknown } } })
    ?.response;
  if (!response) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  const detail = typeof response.data?.detail === 'string' ? response.data.detail : '';
  switch (response.status) {
    case 404:
      return 'Không tìm thấy vé. Mã QR hoặc mã vé không hợp lệ.';
    case 409:
      return detail.includes('showtime')
        ? 'Vé không dành cho suất chiếu này.'
        : 'Vé không hợp lệ (đã hủy hoặc chưa thanh toán).';
    case 410:
      return 'Vé đã hết hạn: suất chiếu đã kết thúc.';
    case 401:
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    case 403:
      return 'Tài khoản này không có quyền soát vé.';
    case 422:
      return 'Mã nhập vào không đúng định dạng.';
    default:
      return 'Có lỗi khi soát vé. Vui lòng thử lại.';
  }
}
