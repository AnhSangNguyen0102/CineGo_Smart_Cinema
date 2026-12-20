import React, { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MOVIE_NOT_FOUND } from '../api/catalog';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import MovieHero from '../components/detail/MovieHero';
import ShowtimePicker from '../components/detail/ShowtimePicker';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { MovieDetailSkeleton } from '../components/ui/Skeletons';
import { useMovieDetail } from '../hooks/useMovies';

export const MovieDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: movie, isLoading, error, refetch } = useMovieDetail(id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  const errorStatus = (error as { status?: number } | null)?.status;
  const isNotFound =
    error?.message === MOVIE_NOT_FOUND || errorStatus === 404 || errorStatus === 422;

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      {/* Same ambient background as the Home page */}
      <AmbientEffects
        galaxy={{ nebulaOpacity: 1, starOpacity: 1 }}
        shootingStars={{ count: 6, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 520, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1">
        {isLoading ? (
          <MovieDetailSkeleton />
        ) : movie ? (
          <>
            <MovieHero movie={movie} />
            <ShowtimePicker movie={movie} />
          </>
        ) : (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10">
            {isNotFound ? (
              <EmptyState
                type="search"
                title="Không tìm thấy phim"
                description="Phim không tồn tại hoặc đã ngừng chiếu."
                actionText="Về trang chủ"
                onAction={() => navigate('/')}
              />
            ) : (
              <ErrorState
                title="Không tải được thông tin phim"
                message="Đã có lỗi khi kết nối máy chủ. Vui lòng thử lại."
                retryText="Thử lại"
                onRetry={() => refetch()}
              />
            )}
          </div>
        )}
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

export default MovieDetailPage;
