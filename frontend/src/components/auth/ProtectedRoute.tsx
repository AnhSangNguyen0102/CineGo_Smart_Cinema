import React from 'react';
import { Navigate, useLocation, Outlet, Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';

interface ProtectedRouteProps {
  children?: React.ReactNode;
  allowedRoles?: string[];
}

export function getDefaultRouteForRole(role?: string | null): string {
  if (role === 'admin') return '/admin';
  if (role === 'staff') return '/staff/check-in';
  return '/';
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const tokenExpired = useAuthStore((state) => state.isTokenExpired());
  const passwordChanged = useAuthStore((state) => state.passwordChanged);
  const location = useLocation();

  if (!isAuthenticated || tokenExpired) {
    if (passwordChanged) {
      return <Navigate to="/login?reset=1" replace />;
    }
    const currentPath = encodeURIComponent(location.pathname + location.search + location.hash);
    return <Navigate to={`/login?redirect=${currentPath}`} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && (!user || !allowedRoles.includes(user.role))) {
    const fallbackPath = getDefaultRouteForRole(user?.role);
    return (
      <div className="min-h-screen bg-[#070913] text-cinema-text flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-card bg-cinema-card/85 border border-cinema-border/90 backdrop-blur-xl p-8 text-center shadow-2xl">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7 text-brand" />
          </div>
          <span className="text-xs font-bold uppercase tracking-widest text-brand">403 Forbidden</span>
          <h1 className="text-2xl font-extrabold text-white mt-1">Không có quyền truy cập</h1>
          <p className="text-sm text-cinema-muted mt-2">
            Tài khoản hiện tại (<strong className="text-white">{user?.role || 'guest'}</strong>) không có quyền truy cập khu vực này.
          </p>
          <Link
            to={fallbackPath}
            className="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn bg-brand hover:bg-brand-600 text-white text-xs font-bold uppercase tracking-wider transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay về trang phù hợp</span>
          </Link>
        </div>
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
};

export default ProtectedRoute;
