// Branded e-ticket: drawn on a canvas in the staff's browser, then wrapped in a one-page A4 PDF.
// No libraries: the PDF writer below only needs one JPEG image per page.

import { CANVAS_FONT, loadCanvasFont } from './canvas-font';
import { SITE } from './site';

export interface TicketSegment {
  label: string; // Outward / Return
  from: string; // "Karachi (KHI)"
  to: string;
  date: string;
  departs: string;
  arrives: string;
  airline: string;
  flightNo: string;
}

export interface TicketData {
  ref: string; // TripnTravel booking reference
  pnr: string; // airline booking code
  passengers: string[];
  cabin: string;
  baggage: string;
  segments: TicketSegment[];
  notes: string;
  issued: string;
}

const W = 1240;
const H = 1754;
const INK = '#12130F';
const MUTED = '#5E5E5E';
const LINE = '#E4E1D8';
const YELLOW = '#F5D000';
const SAND = '#F6F4EE';
const FONT = CANVAS_FONT;

const codeOf = (place: string) => /\(([A-Za-z]{3})\)/.exec(place)?.[1]?.toUpperCase() || '';
const cityOf = (place: string) => place.replace(/\s*\([A-Za-z]{3}\)\s*/, '').trim();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color = INK,
  weight: 'normal' | 'bold' = 'normal',
  align: CanvasTextAlign = 'left',
  spacing = '0px',
) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = spacing;
  ctx.fillText(s, x, y);
  ctx.letterSpacing = '0px';
}

function fit(ctx: CanvasRenderingContext2D, s: string, maxWidth: number): string {
  if (ctx.measureText(s).width <= maxWidth) return s;
  let out = s;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) out = out.slice(0, -1);
  return out + '…';
}

// Code 39 patterns (n = narrow, w = wide), bar/space alternating, starting with a bar.
const C39: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
};

function barcode(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, h: number, unit: number) {
  const chars = ('*' + value.toUpperCase().replace(/[^0-9A-Z. -]/g, '') + '*').split('');
  let cx = x;
  ctx.fillStyle = INK;
  for (const ch of chars) {
    const pat = C39[ch];
    if (!pat) continue;
    for (let i = 0; i < 9; i++) {
      const w = (pat[i] === 'w' ? 3 : 1) * unit;
      if (i % 2 === 0) ctx.fillRect(cx, y, w, h);
      cx += w;
    }
    cx += unit; // gap between characters
  }
  return cx - x;
}

function barcodeWidth(value: string, unit: number) {
  const n = value.toUpperCase().replace(/[^0-9A-Z. -]/g, '').length + 2;
  return n * 16 * unit - unit; // per character: 3 wide (3u) + 6 narrow (1u) = 15u, plus a 1u gap
}

export async function renderTicket(data: TicketData): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  await loadCanvasFont();
  const logo = await loadImage('/img/logo-email.png?v=2');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Header
  if (logo) ctx.drawImage(logo, 60, 44, 380, Math.round((380 * logo.height) / logo.width));
  text(ctx, 'E-TICKET', W - 60, 92, 50, INK, 'bold', 'right', '5px');
  text(ctx, 'Booking confirmation', W - 60, 132, 26, MUTED, 'normal', 'right');
  text(ctx, `Issued ${data.issued}`, W - 60, 168, 22, MUTED, 'normal', 'right');
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, 214, W, 14);

  // Status + references
  let y = 262;
  rr(ctx, 60, y, 290, 92, 46);
  ctx.fillStyle = '#E8F7EC';
  ctx.fill();
  ctx.fillStyle = '#1E9E4A';
  ctx.beginPath();
  ctx.arc(106, y + 46, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(98, y + 46);
  ctx.lineTo(104, y + 53);
  ctx.lineTo(115, y + 39);
  ctx.stroke();
  text(ctx, 'CONFIRMED', 138, y + 57, 30, '#146B31', 'bold', 'left', '2px');

  const refBox = (label: string, value: string, x: number, w: number, dark = false) => {
    rr(ctx, x, y, w, 92, 16);
    ctx.fillStyle = dark ? INK : SAND;
    ctx.fill();
    rr(ctx, x, y, 8, 92, 4);
    ctx.fillStyle = YELLOW;
    ctx.fill();
    text(ctx, label, x + 28, y + 32, 19, dark ? '#B5B5B5' : MUTED, 'bold', 'left', '2px');
    ctx.font = `bold 40px ${FONT}`;
    text(ctx, fit(ctx, value || '-', w - 56), x + 28, y + 75, 40, dark ? YELLOW : INK, 'bold', 'left', '3px');
  };
  refBox('BOOKING REFERENCE', data.ref, 376, 400);
  refBox('AIRLINE CODE (PNR)', data.pnr, 796, 384, true);

  // Passengers
  y = 404;
  text(ctx, 'PASSENGERS', 60, y, 22, MUTED, 'bold', 'left', '4px');
  y += 20;
  const pax = data.passengers.slice(0, 6);
  // With two flights, more than two names go in two columns so nothing runs under the footer.
  const cols = pax.length > 2 && data.segments.length > 1 ? 2 : 1;
  const stride = pax.length > 3 ? 62 : 68;
  const rowH = stride - 10;
  const colW = cols === 2 ? 554 : 1120;
  pax.forEach((name, i) => {
    const x = 60 + (i % cols) * (colW + 12);
    rr(ctx, x, y, colW, rowH, 14);
    ctx.fillStyle = Math.floor(i / cols) % 2 ? '#FFFFFF' : SAND;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = YELLOW;
    ctx.beginPath();
    ctx.arc(x + 44, y + rowH / 2, 20, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, String(i + 1), x + 44, y + rowH / 2 + 8, 22, INK, 'bold', 'center');
    const size = cols === 2 ? 26 : 32;
    ctx.font = `bold ${size}px ${FONT}`;
    text(ctx, fit(ctx, name.toUpperCase(), cols === 2 ? 440 : 720), x + 88, y + rowH / 2 + 10, size, INK, 'bold', 'left', '1px');
    if (cols === 1) {
      text(ctx, (data.cabin || 'Economy').toUpperCase(), 1148, y + rowH / 2 + 8, 22, MUTED, 'bold', 'right', '2px');
    }
    if (i % cols === cols - 1 || i === pax.length - 1) y += stride;
  });

  // Flights, drawn like boarding passes
  const gap = cols === 2 && pax.length > 4 ? 12 : 24;
  y += gap;
  const segs = data.segments.slice(0, 2);
  const cardH = segs.length > 1 ? 360 : 430;
  segs.forEach((seg) => {
    const x0 = 60;
    const cw = 1120;
    rr(ctx, x0, y, cw, cardH, 24);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#D9D5C7';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // top band
    ctx.save();
    rr(ctx, x0, y, cw, cardH, 24);
    ctx.clip();
    ctx.fillStyle = INK;
    ctx.fillRect(x0, y, cw, 74);
    ctx.fillStyle = YELLOW;
    ctx.fillRect(x0, y + 74, cw, 6);
    ctx.restore();
    text(ctx, seg.label.toUpperCase(), x0 + 34, y + 49, 26, YELLOW, 'bold', 'left', '4px');
    text(ctx, seg.date, x0 + cw - 34, y + 49, 28, '#FFFFFF', 'bold', 'right');

    const fc = codeOf(seg.from);
    const tc = codeOf(seg.to);
    const pad = segs.length > 1 ? 0 : 30;

    // Times lead: they are what a traveller looks for first at the airport.
    const end = (label: string, time: string, code: string, place: string, x: number, align: 'left' | 'right') => {
      text(ctx, label, x, y + 122 + pad, 19, MUTED, 'bold', align, '3px');
      let size = 88;
      ctx.font = `bold ${size}px ${FONT}`;
      while (size > 40 && ctx.measureText(time || '-').width > 350) ctx.font = `bold ${(size -= 4)}px ${FONT}`;
      text(ctx, fit(ctx, time || '-', 350), x, y + 196 + pad, size, INK, 'bold', align);
      ctx.font = `bold 28px ${FONT}`;
      text(ctx, fit(ctx, [code, cityOf(place)].filter(Boolean).join('  '), 350), x, y + 234 + pad, 28, INK, 'bold', align);
    };
    end('DEPARTS', seg.departs, fc, seg.from, x0 + 44, 'left');
    end('ARRIVES', seg.arrives, tc, seg.to, x0 + cw - 44, 'right');

    // Flight path with a plane in the middle
    const lineY = y + 172 + pad;
    const mid = x0 + cw / 2;
    ctx.strokeStyle = '#B9B4A3';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.setLineDash([4, 14]);
    ctx.beginPath();
    ctx.moveTo(x0 + 420, lineY);
    ctx.lineTo(mid - 56, lineY);
    ctx.moveTo(mid + 56, lineY);
    ctx.lineTo(x0 + cw - 420, lineY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = YELLOW;
    ctx.beginPath();
    ctx.arc(mid, lineY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(mid, lineY);
    ctx.rotate(Math.PI / 2);
    ctx.scale(2.5, 2.5);
    ctx.translate(-11.5, -12);
    ctx.fillStyle = INK;
    ctx.fill(new Path2D('M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z'));
    ctx.restore();

    // perforation + notches
    const perfY = y + cardH - 110;
    ctx.strokeStyle = '#C9C5B8';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(x0 + 24, perfY);
    ctx.lineTo(x0 + cw - 24, perfY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#D9D5C7';
    ctx.lineWidth = 2.5;
    [x0, x0 + cw].forEach((nx, idx) => {
      ctx.beginPath();
      ctx.arc(nx, perfY, 18, idx === 0 ? -Math.PI / 2 : Math.PI / 2, idx === 0 ? Math.PI / 2 : -Math.PI / 2);
      ctx.fill();
      ctx.stroke();
    });

    // The stub: what the check-in counter asks for
    const cells: Array<[string, string, number, number]> = [
      ['AIRLINE', seg.airline || '-', 44, 330],
      ['FLIGHT', seg.flightNo || '-', 400, 220],
      ['CLASS', data.cabin || 'Economy', 646, 210],
      ['PNR', data.pnr || '-', 882, 200],
    ];
    cells.forEach(([k, v, dx, w]) => {
      text(ctx, k, x0 + dx, perfY + 38, 19, MUTED, 'bold', 'left', '3px');
      ctx.font = `bold 32px ${FONT}`;
      text(ctx, fit(ctx, v, w), x0 + dx, perfY + 82, 32, INK, 'bold');
    });
    y += cardH + gap;
  });

  // Baggage + notes
  const infoY = y;
  const info = (label: string, value: string, x: number, size: number, weight: 'normal' | 'bold') => {
    rr(ctx, x, infoY, 545, 100, 16);
    ctx.fillStyle = SAND;
    ctx.fill();
    text(ctx, label, x + 28, infoY + 36, 19, MUTED, 'bold', 'left', '3px');
    ctx.font = `${weight} ${size}px ${FONT}`;
    text(ctx, fit(ctx, value, 490), x + 28, infoY + 80, size, INK, weight);
  };
  info('BAGGAGE', data.baggage || 'As per airline rules', 60, 30, 'bold');
  info('NOTES', data.notes || '-', 635, 26, 'normal');
  y = infoY + 100 + gap;

  // Travel tips
  rr(ctx, 60, y, 1120, 100, 16);
  ctx.fillStyle = '#FFFBE0';
  ctx.fill();
  ctx.strokeStyle = '#F0E08A';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'BEFORE YOU TRAVEL', 88, y + 34, 19, '#7A6A00', 'bold', 'left', '3px');
  ctx.font = `22px ${FONT}`;
  text(ctx, fit(ctx, 'Carry your original passport or CNIC. The name on the ticket must match it exactly.', 1060), 88, y + 64, 22, INK);
  text(ctx, fit(ctx, 'Reach the airport early. Check-in and baggage rules are set by the airline.', 1060), 88, y + 90, 22, INK);

  // Footer with barcode
  const fy = H - 150;
  ctx.fillStyle = INK;
  ctx.fillRect(0, fy, W, 150);
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, fy, W, 10);
  text(ctx, 'Need help? We are here.', 60, fy + 58, 30, YELLOW, 'bold');
  text(ctx, `WhatsApp ${SITE.phone}   Call ${SITE.callPhone}`, 60, fy + 96, 24, '#FFFFFF');
  text(ctx, 'tripntravel.pk   |   Kashmir Road, P.E.C.H.S, Karachi', 60, fy + 128, 20, '#B5B5B5');
  rr(ctx, 760, fy + 28, 420, 100, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  const unit = 2;
  const bw = barcodeWidth(data.ref, unit);
  barcode(ctx, data.ref, 760 + (420 - bw) / 2, fy + 38, 50, unit);
  text(ctx, data.ref, 970, fy + 116, 22, INK, 'bold', 'center', '4px');

  return canvas;
}

export function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The ticket image could not be made.'))), 'image/jpeg', 0.9),
  );
}

// One A4 page that holds the full-page JPEG.
export function canvasToPdf(canvas: HTMLCanvasElement): Blob {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.93);
  const bin = atob(dataUrl.split(',')[1]);
  const jpg = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) jpg[i] = bin.charCodeAt(i);

  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (b: Uint8Array) => {
    parts.push(b);
    size += b.length;
  };
  const str = (s: string) => push(enc.encode(s));
  const obj = (n: number) => {
    offsets[n] = size;
  };

  const content = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
  str('%PDF-1.4\n');
  obj(1);
  str('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  obj(2);
  str('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  obj(3);
  str(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
  );
  obj(4);
  str(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`,
  );
  push(jpg);
  str('\nendstream\nendobj\n');
  obj(5);
  str(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
  const xref = size;
  str('xref\n0 6\n0000000000 65535 f \n');
  for (let n = 1; n <= 5; n++) str(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  str(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

// Fills the ticket form from the lines the customer sent with their flight request.
export function ticketFromBooking(
  ref: string,
  lines: string[] | undefined,
  fallbackName: string,
): TicketData {
  const L = lines || [];
  const segments: TicketSegment[] = [];
  for (const line of L) {
    // The date looks like "Thu, 10 Dec 2026"; place names can contain commas too ("Dubai, UAE (DXB)").
    const m =
      /^(Outward|Return): (.+?) → (.+), ([A-Z][a-z]{2}, \d{1,2} [A-Z][a-z]{2,8} \d{4})$/.exec(line) ||
      /^(Outward|Return): (.+?) → (.+), (.+)$/.exec(line);
    if (m) {
      segments.push({
        label: m[1],
        from: m[2],
        to: m[3],
        date: m[4],
        departs: '',
        arrives: '',
        airline: '',
        flightNo: '',
      });
    }
  }
  const trav = L.find((l) => l.startsWith('Travellers: '));
  const passengers = trav ? trav.slice(12).split(',').map((s) => s.trim()).filter(Boolean) : [];
  const cabin = (L.find((l) => /·/.test(l))?.split('·').pop() || 'Economy').trim();
  return {
    ref,
    pnr: '',
    passengers: passengers.length ? passengers : [fallbackName],
    cabin,
    baggage: '',
    segments: segments.length
      ? segments
      : [{ label: 'Outward', from: '', to: '', date: '', departs: '', arrives: '', airline: '', flightNo: '' }],
    notes: '',
    issued: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  };
}
