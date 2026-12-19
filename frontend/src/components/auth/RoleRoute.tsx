import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import ProtectedRoute from './ProtectedRoute';

interface RoleRouteProps {
  roles: string[];
  children: React.ReactNode;
}

/** Signed-in users with one of `roles` see the page; others get a short "no access" notice. */
export const RoleRoute: React.FC<RoleRouteProps> = ({ roles, children }) => {
  const role = useAuthStore((s) => s.user?.role);

  return (
    <ProtectedRoute>
      {role && roles.includes(role) ? (
        children
      ) : (
        <div className="min-h-screen flex items-center justify-center px-4">
          <div className="max-w-sm text-center rounded-2xl bg-[#0b0f24] border border-white/15 p-8">
            <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h1 className="text-lg font-bold text-white">Bạn không có quyền truy cập</h1>
            <p className="mt-1.5 text-sm text-cinema-muted">
              Trang này chỉ dành cho nhân viên rạp.
            </p>
            <Link
              to="/"
              className="mt-5 inline-flex px-4 py-2 rounded-btn bg-brand text-white text-sm font-bold hover:bg-brand/90"
            >
              Về trang chủ
            </Link>
          </div>
        </div>
      )}
    </ProtectedRoute>
  );
};

export default RoleRoute;
