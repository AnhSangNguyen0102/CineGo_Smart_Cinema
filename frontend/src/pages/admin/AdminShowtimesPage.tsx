import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, CalendarClock, Pencil, XCircle, Loader2, AlertCircle, X, Armchair } from 'lucide-react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  listAdminShowtimes,
  listAdminMovies,
  listAdminCinemas,
  createAdminShowtime,
  updateAdminShowtime,
  cancelAdminShowtime,
  AdminShowtime,
} from '../../api/admin';
import { formatCurrencyVND, formatVietnamDateTime } from '../../utils/formatters';

function toLocalDateTimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 24 * 3600 * 1000);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

const SHOWTIME_BADGE: Record<string, string> = {
  scheduled: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  cancelled: 'border-red-500/40 bg-red-500/15 text-red-300',
  completed: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
};

export const AdminShowtimesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [filterMovieId, setFilterMovieId] = useState('');
  const [filterCinemaId, setFilterCinemaId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingShowtime, setEditingShowtime] = useState<AdminShowtime | null>(null);
  const [movieId, setMovieId] = useState('');
  const [hallId, setHallId] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [basePrice, setBasePrice] = useState('95000');
  const [language, setLanguage] = useState('English');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<AdminShowtime | null>(null);

  const { data: moviesData } = useQuery({
    queryKey: ['admin-movies-showtime'],
    queryFn: () => listAdminMovies({ page: 1, page_size: 100 }),
  });

  const { data: cinemas = [] } = useQuery({
    queryKey: ['admin-cinemas-showtime'],
    queryFn: listAdminCinemas,
  });

  const { data: showtimes = [], isLoading } = useQuery({
    queryKey: ['admin-showtimes', filterMovieId, filterCinemaId, filterStatus],
    queryFn: () =>
      listAdminShowtimes({
        movie_id: filterMovieId || undefined,
        cinema_id: filterCinemaId || undefined,
        status: filterStatus || undefined,
      }),
  });

  const movies = moviesData?.items || [];
  const allHalls = useMemo(
    () =>
      cinemas.flatMap((c) =>
        c.halls.map((h) => ({
          id: h.id,
          label: `${c.name} · ${h.name} (${h.hall_type})`,
        }))
      ),
    [cinemas]
  );

  const computeEndLocal = (selectedMovieId: string, startValue: string) => {
    const movie = movies.find((m) => m.id === selectedMovieId);
    if (!movie || !startValue) return '';
    const startMs = new Date(startValue).getTime();
    if (isNaN(startMs)) return '';
    const endMs = startMs + (movie.duration_minutes + 15) * 60 * 1000;
    return toLocalDateTimeInput(new Date(endMs).toISOString());
  };

  const openCreateModal = () => {
    const defaultMovie = movies[0]?.id || '';
    const defaultHall = allHalls[0]?.id || '';
    const defaultStart = toLocalDateTimeInput();
    setEditingShowtime(null);
    setMovieId(defaultMovie);
    setHallId(defaultHall);
    setStartLocal(defaultStart);
    setEndLocal(computeEndLocal(defaultMovie, defaultStart) || defaultStart);
    setBasePrice('95000');
    setLanguage(movies[0]?.language || 'English');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (st: AdminShowtime) => {
    setEditingShowtime(st);
    setMovieId(st.movie_id);
    setHallId(st.hall_id);
    setStartLocal(toLocalDateTimeInput(st.start_at));
    setEndLocal(toLocalDateTimeInput(st.end_at));
    setBasePrice(String(st.base_price));
    setLanguage(st.language || '');
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!movieId || !hallId) throw new Error('Vui lòng chọn phim và phòng chiếu.');
      if (!startLocal || !endLocal) throw new Error('Vui lòng chọn thời gian bắt đầu và kết thúc.');
      const startIso = new Date(startLocal).toISOString();
      const endIso = new Date(endLocal).toISOString();
      if (new Date(endIso) <= new Date(startIso)) {
        throw new Error('Thời gian kết thúc phải sau thời gian bắt đầu.');
      }

      const payload = {
        movie_id: movieId,
        hall_id: hallId,
        start_at: startIso,
        end_at: endIso,
        base_price: Number(basePrice) || 0,
        language: language.trim() || null,
      };

      if (editingShowtime) {
        return updateAdminShowtime(editingShowtime.id, payload);
      }
      return createAdminShowtime(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });
      setModalOpen(false);
      setFormError(null);
    },
    onError: (err: any) =>
      setFormError(err?.response?.data?.detail || err?.message || 'Không thể lưu suất chiếu.'),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelAdminShowtime(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });
      setConfirmCancel(null);
    },
  });

  return (
    <AdminLayout
      title="Quản lý Suất chiếu"
      subtitle="Lập lịch chiếu phim theo phòng, tự động kiểm tra trùng giờ và điều chỉnh giá vé cơ bản."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/cinemas"
            className="inline-flex items-center gap-2 rounded-btn border border-cinema-border bg-cinema-cardElevated px-4 py-2.5 text-xs font-bold text-white hover:border-brand"
          >
            <Armchair className="h-4 w-4" />
            Phòng & sơ đồ ghế
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-btn bg-brand px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand/90"
          >
            <Plus className="h-4 w-4" />
            Tạo suất chiếu
          </button>
        </div>
      }
    >
      {/* Filters */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          value={filterMovieId}
          onChange={(e) => setFilterMovieId(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả phim</option>
          {movies.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
        <select
          value={filterCinemaId}
          onChange={(e) => setFilterCinemaId(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả cụm rạp</option>
          {cinemas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="scheduled">Đang mở (scheduled)</option>
          <option value="cancelled">Đã hủy (cancelled)</option>
          <option value="completed">Hoàn tất (completed)</option>
        </select>
      </section>

      {/* Table */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
            <span className="text-sm text-cinema-muted">Đang tải danh sách suất chiếu...</span>
          </div>
        ) : showtimes.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <CalendarClock className="mx-auto h-9 w-9 text-cinema-subtle" />
            <p className="text-sm text-cinema-muted">Không có suất chiếu phù hợp bộ lọc.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                <tr>
                  <th className="py-3 pr-4">Phim</th>
                  <th className="py-3 pr-4">Rạp · Phòng</th>
                  <th className="py-3 pr-4">Bắt đầu — Kết thúc</th>
                  <th className="py-3 pr-4">Giá vé</th>
                  <th className="py-3 pr-4">Đã bán</th>
                  <th className="py-3 pr-4">Trạng thái</th>
                  <th className="py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cinema-border/60">
                {showtimes.map((st) => (
                  <tr key={st.id}>
                    <td className="py-3.5 pr-4 font-bold text-white">{st.movie_title}</td>
                    <td className="py-3.5 pr-4 text-xs text-cinema-muted">
                      {st.cinema_name} · {st.hall_name}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-cinema-muted whitespace-nowrap">
                      <span className="text-white font-semibold">{formatVietnamDateTime(st.start_at)}</span>
                      <br />
                      đến {formatVietnamDateTime(st.end_at)}
                    </td>
                    <td className="py-3.5 pr-4 text-xs font-bold text-accent-gold whitespace-nowrap">
                      {formatCurrencyVND(st.base_price)}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-white">
                      {st.sold_seats} / {st.capacity}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          SHOWTIME_BADGE[st.status] || SHOWTIME_BADGE.completed
                        }`}
                      >
                        {st.status}
                      </span>
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(st)}
                        className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-semibold text-white hover:border-brand"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
                      </button>
                      {st.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(st)}
                          className="inline-flex items-center gap-1 rounded-btn border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Hủy suất
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create/Edit Showtime Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-cinema-border bg-cinema-surface p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-cinema-border pb-3">
              <h2 className="text-lg font-extrabold text-white">
                {editingShowtime ? 'Cập nhật suất chiếu' : 'Tạo suất chiếu mới'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-cinema-muted hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Phim *</label>
                <select
                  value={movieId}
                  onChange={(e) => {
                    const nextMovie = e.target.value;
                    setMovieId(nextMovie);
                    const autoEnd = computeEndLocal(nextMovie, startLocal);
                    if (autoEnd) setEndLocal(autoEnd);
                  }}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
                >
                  {movies.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.duration_minutes}p)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Phòng chiếu *</label>
                <select
                  value={hallId}
                  onChange={(e) => setHallId(e.target.value)}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
                >
                  {allHalls.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-cinema-muted mb-1">Giờ bắt đầu *</label>
                  <input
                    type="datetime-local"
                    value={startLocal}
                    onChange={(e) => {
                      const v = e.target.value;
                      setStartLocal(v);
                      const autoEnd = computeEndLocal(movieId, v);
                      if (autoEnd) setEndLocal(autoEnd);
                    }}
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3 py-2 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinema-muted mb-1">Giờ kết thúc *</label>
                  <input
                    type="datetime-local"
                    value={endLocal}
                    onChange={(e) => setEndLocal(e.target.value)}
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3 py-2 text-white text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-cinema-muted mb-1">Giá vé cơ bản (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    value={basePrice}
                    onChange={(e) => setBasePrice(e.target.value)}
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinema-muted mb-1">Ngôn ngữ / Phụ đề</label>
                  <input
                    type="text"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-cinema-border">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white"
              >
                {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Lưu suất chiếu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Confirm */}
      {confirmCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-cinema-border bg-cinema-surface p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-extrabold text-white">Xác nhận hủy suất chiếu</h3>
            <p className="text-sm text-cinema-muted">
              Hủy suất chiếu <strong className="text-white">{confirmCancel.movie_title}</strong> lúc{' '}
              {formatVietnamDateTime(confirmCancel.start_at)}?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCancel(null)}
                className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(confirmCancel.id)}
                className="rounded-btn bg-red-600 px-4 py-2 text-xs font-bold text-white"
              >
                Xác nhận hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminShowtimesPage;
