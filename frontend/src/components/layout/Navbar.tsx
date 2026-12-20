import React, { useState, useEffect, useRef } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { User, Menu, X, Search, ChevronDown, Ticket, LogOut, LayoutDashboard, QrCode, UserCircle } from 'lucide-react';
import { User, Menu, X, Search, ChevronDown, Ticket, LogOut, ScanLine } from 'lucide-react';
import CineGoLogo from '../CineGoLogo';
import NavbarSearch from './NavbarSearch';
import NavbarCinemaSelect from './NavbarCinemaSelect';
import { useAuthStore } from '../../store/authStore';
import { logout as apiLogout } from '../../api/auth';
import { cn } from '../../utils/cn';
import { useCatalogFilters } from '../../hooks/useCatalogFilters';
import { MovieStatus } from '../../types/movie';

interface NavbarProps {
  onSearchClick?: () => void;
}

export const Navbar: React.FC<NavbarProps> = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const { user, isAuthenticated, logout: storeLogout } = useAuthStore();
  const isStaff = user?.role === 'staff' || user?.role === 'admin';

  // On other pages the Discover section lives on Home.
  const isHome = useLocation().pathname === '/';
  const { filters, setTab, scrollToDiscover } = useCatalogFilters();

  const tabLinks: { tab: MovieStatus; label: string }[] = [
    { tab: 'now_showing', label: 'Đang chiếu' },
    { tab: 'coming_soon', label: 'Sắp chiếu' },
  ];

  const openTab = (e: React.MouseEvent, tab: MovieStatus) => {
    setMobileMenuOpen(false);
    if (!isHome) return; // plain navigation to /?tab=…#discover
    e.preventDefault();
    setTab(tab);
    scrollToDiscover();
  };
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close user dropdown when clicking outside or pressing Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };

    if (userMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    try {
      await apiLogout();
    } catch {
      // safe fallback
    } finally {
      storeLogout();
      navigate('/');
    }
  };

  const showGlassBackground = isScrolled || mobileMenuOpen || mobileSearchOpen;

  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full transition-all duration-300 motion-reduce:transition-none border-b',
        showGlassBackground
          ? 'bg-[#070a1f]/75 backdrop-blur-lg border-white/10 shadow-lg shadow-black/20'
          : 'bg-transparent backdrop-blur-none border-transparent'
      )}
      style={{ minHeight: 'var(--nav-h, 4rem)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3 lg:gap-6">
          {/* 1. Brand Logo & Primary Navigation */}
          <div className="flex items-center gap-4 lg:gap-6 shrink-0">
            <a
              href="/"
              className="flex items-center group focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-btn"
            >
              <CineGoLogo className="h-9 sm:h-10 w-auto transition-transform duration-200 group-hover:scale-105" />
            </a>

            {/* Desktop Navigation Links (shown on >= 1024px; hidden into menu at 768-1023px) */}
            <nav className="hidden lg:flex items-center gap-5 xl:gap-6 shrink-0">
              <a
                href={discoverHref}
                className="text-sm font-semibold text-cinema-text hover:text-brand transition-colors"
              >
                Movies
              </a>
              <Link
                to="/cinemas"
                className="text-sm font-medium text-cinema-muted hover:text-white transition-colors"
              >
                Cinemas
              </Link>
              <Link
                to="/offers"
                className="text-sm font-medium text-cinema-muted hover:text-white transition-colors"
              >
                Offers
              </Link>
            </nav>
          </div>

          {/* 2. Center Section: quick search ("/") */}
          <div className="hidden md:flex items-center justify-center flex-1 max-w-[380px] mx-2">
            <NavbarSearch className="flex-1 min-w-[200px]" />
          </div>

          {/* 3. Right Action: quick booking + account + responsive menu buttons */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Booked tickets: secondary icon button (signed-out visitors are sent to log in first) */}
            <Link
              to="/tickets"
              title="Vé đã đặt"
              aria-label="Vé đã đặt"
              className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-btn text-slate-200 hover:text-white hover:bg-white/10 border border-white/10 hover:border-white/20 transition-colors"
            >
              <Ticket className="w-4 h-4" />
            </Link>

            {/* Account / User Button (sm:flex) */}
            <div className="hidden sm:flex items-center">
              {isAuthenticated && user ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((prev) => !prev)}
                    className="inline-flex items-center gap-2 px-3 h-10 text-xs font-semibold rounded-btn bg-white/5 hover:bg-white/10 text-cinema-text border border-white/10 hover:border-white/20 backdrop-blur-md transition-all cursor-pointer"
                    aria-expanded={userMenuOpen}
                    aria-haspopup="true"
                  >
                    <span className="w-5 h-5 rounded-full bg-brand/20 border border-brand/40 text-brand font-bold text-[10px] flex items-center justify-center">
                      {user.full_name.charAt(0).toUpperCase()}
                    </span>
                    <span className="max-w-[120px] truncate">{user.full_name}</span>
                    <ChevronDown
                      className={cn(
                        'w-3.5 h-3.5 text-cinema-muted transition-transform duration-200',
                        userMenuOpen && 'rotate-180'
                      )}
                    />
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 rounded-card bg-[#070a1f]/95 border border-white/15 backdrop-blur-2xl shadow-2xl py-1.5 z-50 animate-fade-in">
                      <div className="px-3.5 py-2 border-b border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-white truncate">{user.full_name}</p>
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-brand/20 text-brand border border-brand/30 shrink-0">
                            {user.role}
                          </span>
                        </div>
                        <p className="text-[11px] text-cinema-muted truncate">{user.email}</p>
                      </div>

                      <div className="py-1">
                        {user.role === 'admin' && (
                          <Link
                            to="/admin"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-amber-300 hover:text-amber-200 hover:bg-white/10 transition-colors"
                          >
                            <LayoutDashboard className="w-3.5 h-3.5" />
                            <span>Admin Dashboard</span>
                          </Link>
                        )}
                        {(user.role === 'staff' || user.role === 'admin') && (
                          <Link
                            to="/staff/check-in"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-cyan-300 hover:text-cyan-200 hover:bg-white/10 transition-colors"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Soát vé QR (Check-in)</span>
                          </Link>
                        )}
                        {user.role === 'customer' && (
                          <Link
                            to="/tickets"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
                          >
                            <Ticket className="w-3.5 h-3.5 text-brand" />
                            <span>Vé của tôi</span>
                          </Link>
                        )}
                        <Link
                          to="/profile"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
                        >
                          <UserCircle className="w-3.5 h-3.5 text-cinema-muted" />
                          <span>Hồ sơ & Lịch sử đơn</span>
                        </Link>
                        {isStaff && (
                          <Link
                            to="/staff/check-in"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
                          >
                            <ScanLine className="w-3.5 h-3.5 text-brand" />
                            <span>Soát vé</span>
                          </Link>
                        )}
                      </div>

                      <div className="border-t border-white/10 pt-1">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors text-left cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Đăng xuất</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 px-3.5 h-10 text-xs font-semibold rounded-btn bg-transparent hover:bg-white/5 text-cinema-text border border-white/20 hover:border-white/40 transition-colors"
                >
                  <User className="w-3.5 h-3.5 text-cinema-muted" />
                  <span>Đăng nhập</span>
                </Link>
              )}
            </div>

            {/* Mobile Search Toggle Button (<768px) */}
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(!mobileSearchOpen);
                if (mobileMenuOpen) setMobileMenuOpen(false);
              }}
              className="md:hidden flex items-center justify-center w-10 h-10 rounded-btn text-cinema-muted hover:text-white hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-brand"
              aria-label={mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm'}
            >
              <Search className="w-5 h-5" />
            </button>

            {/* Tablet & Mobile Menu Toggle Button (<1024px) */}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(!mobileMenuOpen);
                if (mobileSearchOpen) setMobileSearchOpen(false);
              }}
              className="lg:hidden flex items-center justify-center w-10 h-10 rounded-btn text-cinema-muted hover:text-white hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-brand"
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* 6. Mobile Collapsible Search Bar (Slides down below navbar) */}
      {mobileSearchOpen && (
        <div className="md:hidden border-b border-white/10 bg-[#070a1f]/95 backdrop-blur-2xl px-4 py-3 space-y-3 z-60 animate-fade-in shadow-xl">
          <NavbarSearch
            isMobileOpen={mobileSearchOpen}
            onCloseMobile={() => setMobileSearchOpen(false)}
          />
        </div>
      )}

      {/* 7. Mobile & Tablet Navigation Dropdown Menu (<1024px) */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-white/10 bg-[#070a1f]/95 backdrop-blur-2xl px-4 pt-3 pb-6 space-y-3 z-60 animate-fade-in">
          <a
            href={discoverHref}
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2.5 rounded-btn text-base font-semibold text-white hover:bg-cinema-surface"
          >
            Movies
          </a>
          <Link
            to="/cinemas"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2.5 rounded-btn text-base font-medium text-cinema-muted hover:text-white hover:bg-cinema-surface"
          >
            Cinemas
          </Link>
          <Link
            to="/offers"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2.5 rounded-btn text-base font-medium text-cinema-muted hover:text-white hover:bg-cinema-surface"
          >
            Offers & Deals
          </Link>
          <div className="pt-2 border-t border-cinema-border/60 flex flex-col gap-2">
            {isAuthenticated && user ? (
              <>
                <div className="px-3 py-2 rounded-btn bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{user.full_name}</p>
                    <p className="text-xs text-cinema-muted truncate">{user.email}</p>
                  </div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-brand/20 text-brand border border-brand/30 shrink-0">
                    {user.role}
                  </span>
                </div>
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-btn bg-cinema-surface text-amber-300 border border-cinema-border hover:bg-cinema-hover"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    <span>Admin Dashboard</span>
                  </Link>
                )}
                {(user.role === 'staff' || user.role === 'admin') && (
                  <Link
                    to="/staff/check-in"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-btn bg-cinema-surface text-cyan-300 border border-cinema-border hover:bg-cinema-hover"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Soát vé QR (Check-in)</span>
                  </Link>
                )}
                {user.role === 'customer' && (
                  <Link
                    to="/tickets"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-btn bg-cinema-surface text-cinema-text border border-cinema-border hover:bg-cinema-hover"
                  >
                    <Ticket className="w-4 h-4 text-brand" />
                    <span>Vé của tôi</span>
                  </Link>
                )}
                <Link
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-btn bg-cinema-surface text-cinema-text border border-cinema-border hover:bg-cinema-hover"
                >
                  <UserCircle className="w-4 h-4 text-cinema-muted" />
                  <span>Hồ sơ & Lịch sử đơn</span>
                </Link>
                {isStaff && (
                  <Link
                    to="/staff/check-in"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-btn bg-cinema-surface text-cinema-text border border-cinema-border hover:bg-cinema-hover"
                  >
                    <ScanLine className="w-4 h-4 text-brand" />
                    <span>Soát vé</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-btn text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-left cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Đăng xuất</span>
                </button>
              </>
            ) : (
              <div className="flex flex-col sm:hidden gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-2.5 text-center text-sm font-semibold rounded-btn bg-transparent text-cinema-text border border-white/20"
                >
                  Đăng nhập
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
