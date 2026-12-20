import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Film, Home } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 1, starOpacity: 1 }}
        shootingStars={{ count: 6, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 520, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-16">
        <div className="w-full max-w-lg rounded-card bg-cinema-card/85 border border-cinema-border/90 backdrop-blur-xl p-8 sm:p-10 text-center shadow-2xl shadow-black/70">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-brand/15 border border-brand/30 text-brand">
            <Film className="h-8 w-8" aria-hidden="true" />
          </div>

          <p className="text-6xl sm:text-7xl font-black tracking-tight text-white/95 leading-none mb-3">
            404
          </p>

          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight mb-2">
            Không tìm thấy trang
          </h1>

          <p className="text-sm text-cinema-muted max-w-sm mx-auto mb-8 leading-relaxed">
            Đường dẫn bạn truy cập không tồn tại hoặc đã bị thay đổi.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-btn bg-brand hover:bg-brand-600 text-white font-bold text-sm transition-colors shadow-lg shadow-brand/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Về trang chủ</span>
            </Link>

            <button
              type="button"
              onClick={() => navigate(-1)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-btn bg-white/5 hover:bg-white/10 border border-cinema-border hover:border-cinema-muted/50 text-cinema-text font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Quay lại trang trước</span>
            </button>
          </div>
        </div>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

export default NotFoundPage;
