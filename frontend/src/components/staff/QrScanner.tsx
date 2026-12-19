import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { CameraOff } from 'lucide-react';

interface QrScannerProps {
  /** Called with the decoded text; the scanner keeps running. */
  onScan: (text: string) => void;
  /** Stop decoding (camera stays on) while a result is shown. */
  paused?: boolean;
}

/** Live camera preview that decodes QR codes a few times per second with jsQR. */
export const QrScanner: React.FC<QrScannerProps> = ({ onScan, paused = false }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onScanRef = useRef(onScan);
  const pausedRef = useRef(paused);
  const [error, setError] = useState<string | null>(null);

  onScanRef.current = onScan;
  pausedRef.current = paused;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let cancelled = false;

    const tick = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!cancelled && video && canvas && !pausedRef.current && video.readyState >= 2) {
        // Decode a downscaled frame: fast enough and plenty for a phone-screen QR
        const scale = Math.min(1, 640 / (video.videoWidth || 640));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx && canvas.width && canvas.height) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(image.data, image.width, image.height, {
            inversionAttempts: 'dontInvert',
          });
          if (code?.data) onScanRef.current(code.data);
        }
      }
      if (!cancelled) timer = window.setTimeout(tick, 200);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Trình duyệt này không hỗ trợ camera. Hãy nhập mã vé bên dưới.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        tick();
      } catch (err) {
        const name = (err as { name?: string })?.name;
        setError(
          name === 'NotAllowedError'
            ? 'Bạn chưa cho phép dùng camera. Bật quyền camera cho trang này hoặc nhập mã vé bên dưới.'
            : 'Không mở được camera. Hãy nhập mã vé bên dưới.'
        );
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (error) {
    return (
      <div className="aspect-square w-full rounded-2xl border border-dashed border-white/20 bg-white/[0.03] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <CameraOff className="w-10 h-10 text-cinema-muted" />
        <p className="text-sm text-slate-300">{error}</p>
      </div>
    );
  }

  return (
    <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-black border border-white/15">
      <video
        ref={videoRef}
        className="absolute inset-0 w-full h-full object-cover"
        muted
        playsInline
      />
      <canvas ref={canvasRef} className="hidden" />
      {/* Aiming frame */}
      <div className="pointer-events-none absolute inset-[14%] rounded-xl border-2 border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
      {!paused && (
        <div className="pointer-events-none absolute inset-x-[14%] top-[14%] h-0.5 bg-emerald-400/80 shadow-[0_0_12px_rgba(52,211,153,0.9)] animate-scan-line" />
      )}
    </div>
  );
};

export default QrScanner;
