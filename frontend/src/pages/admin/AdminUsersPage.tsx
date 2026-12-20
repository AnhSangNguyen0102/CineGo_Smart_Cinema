import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Users, ShieldCheck, Loader2, X, AlertCircle } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { listAdminUsers, updateAdminUser } from '../../api/admin';
import { UserPublic } from '../../types/auth';
import { useAuthStore } from '../../store/authStore';

const ROLE_BADGE: Record<string, string> = {
  admin: 'border-brand/50 bg-brand/20 text-brand',
  staff: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  customer: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
};

export const AdminUsersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [editingUser, setEditingUser] = useState<UserPublic | null>(null);
  const [nextRole, setNextRole] = useState<'customer' | 'staff' | 'admin'>('customer');
  const [nextStatus, setNextStatus] = useState<'active' | 'inactive' | 'locked'>('active');
  const [formError, setFormError] = useState<string | null>(null);

  const { data: users = [], isLoading } = useQuery<UserPublic[]>({
    queryKey: ['admin-users', q, roleFilter, statusFilter],
    queryFn: () =>
      listAdminUsers({
        q: q.trim() || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        page: 1,
        page_size: 100,
      }),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingUser) return;
      if (editingUser.id === currentUserId && (nextRole !== 'admin' || nextStatus !== 'active')) {
        throw new Error('Không thể tự hạ quyền hoặc khóa chính tài khoản đang đăng nhập.');
      }
      return updateAdminUser(editingUser.id, { role: nextRole, status: nextStatus });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setEditingUser(null);
      setFormError(null);
    },
    onError: (err: any) =>
      setFormError(err?.response?.data?.detail || err?.message || 'Không thể cập nhật người dùng.'),
  });

  const openEditUser = (u: UserPublic) => {
    setEditingUser(u);
    setNextRole((u.role as 'customer' | 'staff' | 'admin') || 'customer');
    setNextStatus((u.status as 'active' | 'inactive' | 'locked') || 'active');
    setFormError(null);
  };

  return (
    <AdminLayout
      title="Quản lý Người dùng & Phân quyền"
      subtitle="Tìm kiếm tài khoản thành viên, gán vai trò Staff/Admin và khóa/mở khóa tài khoản."
    >
      {/* Filters */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên hoặc email..."
            className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 pl-10 pr-4 py-2.5 text-sm text-white"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả vai trò</option>
          <option value="customer">customer</option>
          <option value="staff">staff</option>
          <option value="admin">admin</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="active">active</option>
          <option value="inactive">inactive</option>
          <option value="locked">locked</option>
        </select>
      </section>

      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
            <span className="text-sm text-cinema-muted">Đang tải danh sách người dùng...</span>
          </div>
        ) : users.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Users className="mx-auto h-9 w-9 text-cinema-subtle" />
            <p className="text-sm text-cinema-muted">Không có tài khoản nào phù hợp.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                <tr>
                  <th className="py-3 pr-4">Họ và tên</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Số điện thoại</th>
                  <th className="py-3 pr-4">Vai trò</th>
                  <th className="py-3 pr-4">Trạng thái</th>
                  <th className="py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cinema-border/60">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3.5 pr-4 font-bold text-white">
                      {u.full_name}
                      {u.id === currentUserId && (
                        <span className="ml-2 text-[10px] font-bold uppercase text-accent-gold">(Bạn)</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-cinema-muted">{u.email}</td>
                    <td className="py-3.5 pr-4 text-xs text-cinema-muted">{u.phone || '—'}</td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${
                          ROLE_BADGE[u.role] || ROLE_BADGE.customer
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 text-xs font-semibold text-white">{u.status}</td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditUser(u)}
                        className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-semibold text-white hover:border-brand"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Phân quyền
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-cinema-border bg-cinema-surface p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-cinema-border pb-3">
              <h3 className="text-lg font-extrabold text-white">
                Cập nhật quyền: {editingUser.full_name}
              </h3>
              <button type="button" onClick={() => setEditingUser(null)} className="text-cinema-muted">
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
                <label className="block text-xs text-cinema-muted mb-1">Vai trò (Role)</label>
                <select
                  value={nextRole}
                  disabled={editingUser.id === currentUserId}
                  onChange={(e) => setNextRole(e.target.value as 'customer' | 'staff' | 'admin')}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white disabled:opacity-60"
                >
                  <option value="customer">customer</option>
                  <option value="staff">staff</option>
                  <option value="admin">admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-cinema-muted mb-1">Trạng thái tài khoản</label>
                <select
                  value={nextStatus}
                  disabled={editingUser.id === currentUserId}
                  onChange={(e) => setNextStatus(e.target.value as 'active' | 'inactive' | 'locked')}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white disabled:opacity-60"
                >
                  <option value="active">active</option>
                  <option value="inactive">inactive</option>
                  <option value="locked">locked</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() => updateMutation.mutate()}
                className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white"
              >
                Lưu phân quyền
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminUsersPage;
