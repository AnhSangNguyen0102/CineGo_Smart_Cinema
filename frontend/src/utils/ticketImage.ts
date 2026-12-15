import type { TicketItem } from '../api/tickets';
import { formatHallName, formatVietnamTicketDate } from './formatters';
import { seatTypeLabel } from '../components/booking/seatTypes';

const WIDTH = 720;
const HEIGHT = 1250;

/**
 * Draw a ticket as a PNG (data URL) so it can be saved for offline use at the gate.
 * Only text and the QR are drawn: the poster comes from another origin and would taint the canvas.
 * Returns null when the browser cannot draw (no 2D context).
 */
export function renderTicketPng(ticket: TicketItem, qrCanvas: HTMLCanvasElement): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const { time, date } = formatVietnamTicketDate(ticket.start_at);
  const pad = 56;

  // Card
  ctx.fillStyle = '#0b0f24';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#e50914';
  ctx.fillRect(0, 0, WIDTH, 10);

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#e50914';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('CINEGO · VÉ ĐIỆN TỬ', pad, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  wrapText(ctx, ticket.movie_title, pad, 96, WIDTH - pad * 2, 54, 2);

  // Info grid: date | time, cinema (full width), hall
  const label = (text: string, x: number, top: number) => {
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(text, x, top);
  };
  const value = (text: string, x: number, top: number, maxWidth: number, maxLines = 1) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 30px sans-serif';
    return wrapText(ctx, text, x, top + 30, maxWidth, 38, maxLines);
  };
  const half = WIDTH / 2 + 10;
  let y = 230;
  label('NGÀY CHIẾU', pad, y);
  value(date, pad, y, half - pad - 20);
  label('GIỜ CHIẾU', half, y);
  value(time, half, y, WIDTH - half - pad);

  y += 96;
  label('RẠP', pad, y);
  const cinemaLines = value(ticket.cinema_name, pad, y, WIDTH - pad * 2, 2);

  y += 58 + cinemaLines * 38;
  label('PHÒNG', pad, y);
  value(formatHallName(ticket.hall_name), pad, y, WIDTH - pad * 2);

  y += 100;
  label('GHẾ', pad, y);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 72px sans-serif';
  const seatText = ticket.seat_type
    ? `${ticket.seat_label} · ${seatTypeLabel(ticket.seat_type)}`
    : ticket.seat_label;
  ctx.fillText(seatText, pad, y + 30);

  // Perforation with notches
  const cutY = y + 140;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.setLineDash([14, 12]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, cutY);
  ctx.lineTo(WIDTH - 40, cutY);
  ctx.stroke();
  ctx.setLineDash([]);
  // Punch the notches out so they are transparent in the saved image
  ctx.globalCompositeOperation = 'destination-out';
  for (const cx of [0, WIDTH]) {
    ctx.beginPath();
    ctx.arc(cx, cutY, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // QR on white
  const qrSize = 380;
  const qrX = (WIDTH - qrSize) / 2;
  const qrY = cutY + 50;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX - 20, qrY - 20, qrSize + 40, qrSize + 40);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(ticket.ticket_code, WIDTH / 2, qrY + qrSize + 44);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '22px sans-serif';
  ctx.fillText('Xuất trình mã QR này tại cổng soát vé', WIDTH / 2, qrY + qrSize + 92);

  return canvas.toDataURL('image/png');
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      if (lines === maxLines - 1) {
        ctx.fillText(`${line}…`, x, y + lines * lineHeight);
        return lines + 1;
      }
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      line = words[i];
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, y + lines * lineHeight);
  return lines + 1;
}

/** Save a data URL as a file through a temporary link. */
export function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
