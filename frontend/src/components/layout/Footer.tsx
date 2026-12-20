import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Phone } from 'lucide-react';
import CineGoLogo from '../CineGoLogo';
import { useCinemas } from '../../hooks/useMovies';
import { useCinemaStore } from '../../store/cinemaStore';
import { PAYMENT_OPTIONS } from '../booking/paymentMethods';
import { cn } from '../../utils/cn';

/** Contact details shown in the footer; change them here when the real ones are known. */
export const SITE_CONTACT = {
  hotline: '1900 0000',
  hotlineHours: '08:00 - 22:00',
  email: 'group6support@cinego.vn',
};

/** Support topics without a page yet: shown as plain text, not as links that lead nowhere. */
const SUPPORT_TOPICS = [
  'Hướng dẫn đặt vé & nhận QR',
  'Câu hỏi thường gặp (FAQs)',
  'Chính sách đổi trả & hoàn vé',
  'Điều khoản sử dụng',
  'Chính sách bảo mật',
];

const headingClass = 'text-sm font-bold uppercase tracking-wide text-rose-300/90 mb-4';
const linkClass = 'text-sm text-slate-300 hover:text-white transition-colors';

export const Footer: React.FC = () => {
  const navigate = useNavigate();
  const { data: cinemas = [] } = useCinemas();
  const setCinemaId = useCinemaStore((s) => s.setCinemaId);

  // Picking a cinema here works like the navbar picker: remember it, then show the movies.
  const openCinema = (id: string) => {
    setCinemaId(id);
    navigate('/#discover');
  };

  return (
    <footer className="relative mt-20 bg-[#070913]/90 text-cinema-muted">
      <div
        className="h-px bg-gradient-to-r from-transparent via-brand to-transparent shadow-[0_0_16px_rgba(229,9,20,0.8)]"
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr_1.3fr] gap-x-8 gap-y-10">
          {/* Brand */}
          <div className="col-span-2 md:col-span-3 lg:col-span-1">
            <Link to="/" aria-label="CineGo - Trang chủ" className="inline-block">
              <CineGoLogo className="h-9 w-auto" />
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-slate-300 max-w-xs">
              Nền tảng đặt vé xem phim thông minh: chọn suất, chọn ghế theo thời gian thực và nhận vé QR ngay trên
              điện thoại.
            </p>
          </div>

          {/* Explore */}
          <nav aria-label="Khám phá">
            <h2 className={headingClass}>Khám phá</h2>
            <ul className="space-y-3">
              <li>
                <Link to="/#discover" className={linkClass}>
                  Phim đang chiếu
                </Link>
              </li>
              <li>
                <Link to="/?tab=coming_soon#discover" className={linkClass}>
                  Phim sắp chiếu
                </Link>
              </li>
              <li>
                <Link to="/tickets" className={linkClass}>
                  Vé của tôi
                </Link>
              </li>
              <li>
                <Link to="/orders" className={linkClass}>
                  Đơn hàng của tôi
                </Link>
              </li>
            </ul>
          </nav>

          {/* Cinemas (live list) */}
          <nav aria-label="Hệ thống rạp">
            <h2 className={headingClass}>Hệ thống rạp</h2>
            {cinemas.length === 0 ? (
              <p className="text-sm text-cinema-subtle">Đang cập nhật</p>
            ) : (
              <ul className="space-y-3">
                {cinemas.map((cinema) => (
                  <li key={cinema.id}>
                    <button
                      type="button"
                      onClick={() => openCinema(cinema.id)}
                      className={cn(linkClass, 'text-left cursor-pointer')}
                    >
                      {cinema.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </nav>

          {/* Support */}
          <div>
            <h2 className={headingClass}>Hỗ trợ khách hàng</h2>
            <ul className="space-y-3">
              {SUPPORT_TOPICS.map((topic) => (
                <li key={topic} className="text-sm text-slate-400">
                  {topic}
                </li>
              ))}
            </ul>
          </div>

          {/* Contact & payment */}
          <div className="col-span-2 md:col-span-1">
            <h2 className={headingClass}>Liên hệ & thanh toán</h2>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 mt-0.5 text-rose-300/90 shrink-0" />
                <span>
                  Hotline:{' '}
                  <a
                    href={`tel:${SITE_CONTACT.hotline.replace(/\s/g, '')}`}
                    className="font-bold text-white hover:underline"
                  >
                    {SITE_CONTACT.hotline}
                  </a>
                  <span className="block text-xs text-cinema-muted">({SITE_CONTACT.hotlineHours})</span>
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-rose-300/90 shrink-0" />
                <span>
                  Email:{' '}
                  <a href={`mailto:${SITE_CONTACT.email}`} className="hover:text-white hover:underline">
                    {SITE_CONTACT.email}
                  </a>
                </span>
              </li>
            </ul>

            <ul className="mt-5 flex flex-wrap gap-2" aria-label="Phương thức thanh toán hỗ trợ">
              {PAYMENT_OPTIONS.map((option) => (
                <li
                  key={option.id}
                  title={option.name}
                  className={cn(
                    'w-11 h-7 rounded-md flex items-center justify-center text-[10px] font-black',
                    option.tileClass
                  )}
                >
                  {option.mark || 'THẺ'}
                  <span className="sr-only">{option.name}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-cinema-muted">Phương thức thanh toán</p>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-cinema-subtle">
          <span>© {new Date().getFullYear()} CineGo Smart Cinema. Bảo lưu mọi quyền.</span>
          <span>Dữ liệu phim do TMDB cung cấp.</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
