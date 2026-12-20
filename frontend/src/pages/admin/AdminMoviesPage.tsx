import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Pencil, Trash2, Loader2, Film, X, AlertCircle } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  listAdminMovies,
  createAdminMovie,
  updateAdminMovie,
  deactivateAdminMovie,
} from '../../api/admin';
import { MovieOut, MovieStatus } from '../../types/movie';

const STATUS_BADGE: Record<MovieStatus, { label: string; cls: string }> = {
  now_showing: {
    label: 'Đang chiếu',
    cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  coming_soon: {
    label: 'Sắp chiếu',
    cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  inactive: {
    label: 'Ngừng chiếu',
    cls: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
  },
};

interface MovieFormState {
  title: string;
  genre: string;
  duration_minutes: string;
  language: string;
  age_rating: string;
  director: string;
  casts: string;
  poster_url: string;
  trailer_url: string;
  description: string;
  status: MovieStatus;
}

const EMPTY_FORM: MovieFormState = {
  title: '',
  genre: 'Action, Sci-Fi',
  duration_minutes: '120',
  language: 'English',
  age_rating: 'T13',
  director: '',
  casts: '',
  poster_url: '',
  trailer_url: '',
  description: '',
  status: 'now_showing',
};

export const AdminMoviesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMovie, setEditingMovie] = useState<MovieOut | null>(null);
  const [form, setForm] = useState<MovieFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MovieOut | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-movies', q, statusFilter],
    queryFn: () =>
      listAdminMovies({
        q: q.trim() || undefined,
        status: statusFilter || undefined,
        page: 1,
        page_size: 100,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const duration = Number(form.duration_minutes);
      if (!form.title.trim()) throw new Error('Tên phim không được để trống.');
      if (!Number.isFinite(duration) || duration <= 0 || duration > 600) {
        throw new Error('Thời lượng phải từ 1 đến 600 phút.');
      }

      const payload = {
        title: form.title.trim(),
        genre: form.genre.trim() || null,
        duration_minutes: duration,
        language: form.language.trim() || null,
        age_rating: form.age_rating.trim() || null,
        director: form.director.trim() || null,
        casts: form.casts.trim() || null,
        poster_url: form.poster_url.trim() || null,
        trailer_url: form.trailer_url.trim() || null,
        description: form.description.trim() || null,
        status: form.status,
      };

      if (editingMovie) {
        return updateAdminMovie(editingMovie.id, payload);
      }
      return createAdminMovie(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-movies'] });
      setModalOpen(false);
      setEditingMovie(null);
      setFormError(null);
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.detail || err?.message || 'Không thể lưu thông tin phim.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deactivateAdminMovie(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-movies'] });
      setConfirmDelete(null);
    },
  });

  const openCreateModal = () => {
    setEditingMovie(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (m: MovieOut) => {
    setEditingMovie(m);
    setForm({
      title: m.title,
      genre: m.genre || '',
      duration_minutes: String(m.duration_minutes),
      language: m.language || '',
      age_rating: m.age_rating || '',
      director: m.director || '',
      casts: m.casts || '',
      poster_url: m.poster_url || '',
      trailer_url: m.trailer_url || '',
      description: m.description || '',
      status: m.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const movies = data?.items || [];

  return (
    <AdminLayout
      title="Quản lý Phim"
      subtitle="Thêm mới, cập nhật thông tin hoặc tạm ngừng phát hành phim trên hệ thống."
      actions={
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-btn bg-brand px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand/90 transition"
        >
          <Plus className="h-4 w-4" />
          Thêm phim mới
        </button>
      }
    >
      {/* Search & Status Filter */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên phim..."
            className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-cinema-subtle focus:border-brand focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-4 py-2.5 text-sm text-white focus:border-brand focus:outline-none"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="now_showing">Đang chiếu</option>
          <option value="coming_soon">Sắp chiếu</option>
          <option value="inactive">Ngừng chiếu</option>
        </select>
      </section>

      {/* Table */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
            <span className="text-sm text-cinema-muted">Đang tải danh sách phim...</span>
          </div>
        ) : movies.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Film className="mx-auto h-9 w-9 text-cinema-subtle" />
            <p className="text-sm text-cinema-muted">Không tìm thấy phim phù hợp.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                <tr>
                  <th className="py-3 pr-4">Phim</th>
                  <th className="py-3 pr-4">Thể loại</th>
                  <th className="py-3 pr-4">Thời lượng</th>
                  <th className="py-3 pr-4">Ngôn ngữ · Nhãn</th>
                  <th className="py-3 pr-4">Trạng thái</th>
                  <th className="py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cinema-border/60">
                {movies.map((m) => {
                  const badge = STATUS_BADGE[m.status] || STATUS_BADGE.inactive;
                  return (
                    <tr key={m.id}>
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-3">
                          {m.poster_url ? (
                            <img
                              src={m.poster_url}
                              alt={m.title}
                              className="h-12 w-9 rounded object-cover border border-cinema-border shrink-0"
                            />
                          ) : (
                            <div className="h-12 w-9 rounded bg-cinema-dark border border-cinema-border flex items-center justify-center shrink-0">
                              <Film className="h-4 w-4 text-cinema-subtle" />
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-white">{m.title}</p>
                            {m.director && (
                              <p className="text-xs text-cinema-muted">ĐD: {m.director}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-cinema-muted">{m.genre || '—'}</td>
                      <td className="py-3.5 pr-4 text-xs font-semibold text-white whitespace-nowrap">
                        {m.duration_minutes} phút
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-cinema-muted">
                        {m.language || 'Standard'} · {m.age_rating || 'P'}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-semibold text-white hover:border-brand"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                        {m.status !== 'inactive' && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(m)}
                            className="inline-flex items-center gap-1 rounded-btn border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Ngừng chiếu
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-cinema-border bg-cinema-surface p-6 space-y-5 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-cinema-border pb-3">
              <h2 className="text-lg font-extrabold text-white">
                {editingMovie ? `Cập nhật phim: ${editingMovie.title}` : 'Thêm phim mới'}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Tên phim *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Thể loại</label>
                <input
                  type="text"
                  value={form.genre}
                  onChange={(e) => setForm({ ...form, genre: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">
                  Thời lượng (phút) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={form.duration_minutes}
                  onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Ngôn ngữ</label>
                <input
                  type="text"
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Giới hạn tuổi</label>
                <input
                  type="text"
                  value={form.age_rating}
                  onChange={(e) => setForm({ ...form, age_rating: e.target.value })}
                  placeholder="P, T13, T16, T18"
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Đạo diễn</label>
                <input
                  type="text"
                  value={form.director}
                  onChange={(e) => setForm({ ...form, director: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Trạng thái</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as MovieStatus })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                >
                  <option value="now_showing">Đang chiếu (now_showing)</option>
                  <option value="coming_soon">Sắp chiếu (coming_soon)</option>
                  <option value="inactive">Ngừng chiếu (inactive)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Diễn viên chính</label>
                <input
                  type="text"
                  value={form.casts}
                  onChange={(e) => setForm({ ...form, casts: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Poster URL</label>
                <input
                  type="url"
                  value={form.poster_url}
                  onChange={(e) => setForm({ ...form, poster_url: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Trailer URL</label>
                <input
                  type="url"
                  value={form.trailer_url}
                  onChange={(e) => setForm({ ...form, trailer_url: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-cinema-muted mb-1">Mô tả phim</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-cinema-border">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="inline-flex items-center gap-2 rounded-btn bg-brand px-5 py-2 text-xs font-bold text-white hover:bg-brand/90 disabled:opacity-60"
              >
                {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingMovie ? 'Lưu thay đổi' : 'Tạo phim'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Deactivate Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-cinema-border bg-cinema-surface p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-extrabold text-white">Xác nhận ngừng chiếu</h3>
            <p className="text-sm text-cinema-muted">
              Bạn có chắc muốn chuyển phim <strong className="text-white">{confirmDelete.title}</strong> sang trạng thái{' '}
              <code>inactive</code>?
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(confirmDelete.id)}
                className="rounded-btn bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminMoviesPage;
