import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Film,
  Building2,
  CalendarClock,
  UtensilsCrossed,
  ReceiptText,
  Users,
  QrCode,
  Shield,
} from 'lucide-react';
import Navbar from '../layout/Navbar';
import Footer from '../layout/Footer';
import AmbientEffects from '../effects/AmbientEffects';

interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

const ADMIN_NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/movies', label: 'Phim', icon: Film, end: false },
  { to: '/admin/cinemas', label: 'Rạp & Ghế', icon: Building2, end: false },
  { to: '/admin/showtimes', label: 'Suất chiếu', icon: CalendarClock, end: false },
  { to: '/admin/food', label: 'Bắp nước & Voucher', icon: UtensilsCrossed, end: false },
  { to: '/admin/orders', label: 'Đơn hàng', icon: ReceiptText, end: false },
  { to: '/admin/users', label: 'Người dùng', icon: Users, end: false },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  title,
  subtitle,
  actions,
  children,
}) => {
  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.75, starOpacity: 0.75 }}
        shootingStars={{ count: 3, angle: 32 }}
        cursorGlow={{ redOpacity: 0.06, indigoOpacity: 0.06, size: 480, easing: 0.08 }}
      />

      <Navbar />

      <div className="relative z-10 flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Sidebar */}
          <aside className="lg:w-64 shrink-0">
            <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-4 space-y-4 lg:sticky lg:top-24">
              <div className="flex items-center gap-2.5 px-2 pb-3 border-b border-cinema-border/70">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/15 border border-brand/35 text-brand">
                  <Shield className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-accent-gold">
                    CineGo Admin
                  </p>
                  <p className="text-[11px] text-cinema-muted">Quản trị hệ thống</p>
                </div>
              </div>

              <nav className="flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
                {ADMIN_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                        isActive
                          ? 'bg-brand text-white shadow-lg shadow-brand/20'
                          : 'text-cinema-muted hover:bg-cinema-cardElevated/70 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </nav>

              <div className="pt-2 border-t border-cinema-border/70">
                <Link
                  to="/staff/check-in"
                  className="flex items-center gap-2.5 rounded-xl border border-cinema-border bg-cinema-dark/70 px-3.5 py-2.5 text-xs font-bold text-emerald-300 hover:border-emerald-500/50 transition"
                >
                  <QrCode className="h-4 w-4 shrink-0" />
                  <span>Mở cổng Soát vé QR</span>
                </Link>
              </div>
            </div>
          </aside>

          {/* Main Admin Workspace */}
          <main className="flex-1 min-w-0 space-y-6">
            <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  {title}
                </h1>
                {subtitle && <p className="mt-1 text-sm text-cinema-muted">{subtitle}</p>}
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
            </div>

            {children}
          </main>
        </div>
      </div>

      <div className="relative z-0">
        <Footer />
      </div>
    </div>
  );
};

export default AdminLayout;
