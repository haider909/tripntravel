// Branded e-ticket: drawn on a canvas in the staff's browser, then wrapped in a one-page A4 PDF.
// No libraries: the PDF writer below only needs one JPEG image per page.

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
const INK = '#161616';
const MUTED = '#5E5E5E';
const LINE = '#E4E1D8';
const YELLOW = '#F5D000';
const SOFT = '#FFF3B0';
const SAND = '#F6F4EE';
const FONT = 'Arial, Helvetica, sans-serif';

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

function plane(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-4, -7);
  ctx.lineTo(-14, -22);
  ctx.lineTo(-19, -22);
  ctx.lineTo(-11, -5);
  ctx.lineTo(-22, -3);
  ctx.lineTo(-26, -9);
  ctx.lineTo(-30, -9);
  ctx.lineTo(-26, 0);
  ctx.lineTo(-30, 9);
  ctx.lineTo(-26, 9);
  ctx.lineTo(-22, 3);
  ctx.lineTo(-11, 5);
  ctx.lineTo(-19, 22);
  ctx.lineTo(-14, 22);
  ctx.lineTo(-4, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export async function renderTicket(data: TicketData): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const logo = await loadImage('/img/logo-email.png');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Header
  if (logo) ctx.drawImage(logo, 60, 48, 330, Math.round((330 * logo.height) / logo.width));
  text(ctx, 'E-TICKET', W - 60, 84, 40, INK, 'bold', 'right', '4px');
  text(ctx, 'Booking confirmation', W - 60, 120, 24, MUTED, 'normal', 'right');
  text(ctx, `Issued ${data.issued}`, W - 60, 152, 20, MUTED, 'normal', 'right');
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, 196, W, 12);

  // Status + references
  let y = 262;
  rr(ctx, 60, y, 250, 64, 32);
  ctx.fillStyle = SOFT;
  ctx.fill();
  ctx.fillStyle = '#1E9E4A';
  ctx.beginPath();
  ctx.arc(94, y + 32, 12, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'CONFIRMED', 120, y + 41, 26, INK, 'bold', 'left', '2px');

  const refBox = (label: string, value: string, x: number, w: number) => {
    rr(ctx, x, y - 8, w, 80, 14);
    ctx.fillStyle = SAND;
    ctx.fill();
    text(ctx, label, x + 22, y + 22, 17, MUTED, 'bold', 'left', '2px');
    ctx.font = `bold 34px ${FONT}`;
    text(ctx, fit(ctx, value || '-', w - 44), x + 22, y + 58, 34, INK, 'bold', 'left', '2px');
  };
  refBox('BOOKING REFERENCE', data.ref, 350, 400);
  refBox('AIRLINE BOOKING CODE (PNR)', data.pnr, 780, 400);

  // Passengers
  y = 400;
  text(ctx, 'PASSENGERS', 60, y, 20, MUTED, 'bold', 'left', '3px');
  y += 24;
  const pax = data.passengers.slice(0, 8);
  pax.forEach((name, i) => {
    rr(ctx, 60, y, 1120, 62, 12);
    ctx.fillStyle = i % 2 ? '#FFFFFF' : SAND;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = YELLOW;
    ctx.beginPath();
    ctx.arc(96, y + 31, 18, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, String(i + 1), 96, y + 38, 20, INK, 'bold', 'center');
    ctx.font = `bold 28px ${FONT}`;
    text(ctx, fit(ctx, name.toUpperCase(), 760), 136, y + 41, 28, INK, 'bold');
    text(ctx, data.cabin || 'Economy', 1150, y + 40, 22, MUTED, 'normal', 'right');
    y += 72;
  });

  // Flights
  y += 28;
  const segs = data.segments.slice(0, 2);
  const segH = segs.length > 1 ? 330 : 380;
  segs.forEach((seg) => {
    text(ctx, 'FLIGHT', 60, y, 20, MUTED, 'bold', 'left', '3px');
    y += 20;
    rr(ctx, 60, y, 1120, segH, 22);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.stroke();

    // chip
    rr(ctx, 90, y + 26, 150, 40, 20);
    ctx.fillStyle = YELLOW;
    ctx.fill();
    text(ctx, seg.label.toUpperCase(), 165, y + 54, 19, INK, 'bold', 'center', '2px');
    text(ctx, seg.date, 1150, y + 54, 24, INK, 'bold', 'right');

    const fc = codeOf(seg.from) || cityOf(seg.from).slice(0, 3).toUpperCase();
    const tc = codeOf(seg.to) || cityOf(seg.to).slice(0, 3).toUpperCase();
    text(ctx, fc, 90, y + 160, 100, INK, 'bold');
    text(ctx, tc, 1150, y + 160, 100, INK, 'bold', 'right');
    ctx.font = `22px ${FONT}`;
    text(ctx, fit(ctx, cityOf(seg.from), 360), 94, y + 200, 22, MUTED);
    text(ctx, fit(ctx, cityOf(seg.to), 360), 1150, y + 200, 22, MUTED, 'normal', 'right');

    // route line
    ctx.strokeStyle = '#C9C5B8';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(420, y + 130);
    ctx.lineTo(820, y + 130);
    ctx.stroke();
    ctx.setLineDash([]);
    plane(ctx, 620, y + 130, 1.3);

    // details grid
    const cells: Array<[string, string]> = [
      ['DEPARTS', seg.departs || '-'],
      ['ARRIVES', seg.arrives || '-'],
      ['AIRLINE', seg.airline || '-'],
      ['FLIGHT', seg.flightNo || '-'],
    ];
    const gy = y + segH - 96;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(90, gy - 22);
    ctx.lineTo(1150, gy - 22);
    ctx.stroke();
    cells.forEach(([k, v], i) => {
      const x = 90 + i * 270;
      text(ctx, k, x, gy + 6, 17, MUTED, 'bold', 'left', '2px');
      ctx.font = `bold 28px ${FONT}`;
      text(ctx, fit(ctx, v, 240), x, gy + 46, 28, INK, 'bold');
    });
    y += segH + 32;
  });

  // Baggage + notes
  const infoY = y;
  rr(ctx, 60, infoY, 540, 110, 16);
  ctx.fillStyle = SAND;
  ctx.fill();
  text(ctx, 'BAGGAGE', 86, infoY + 38, 17, MUTED, 'bold', 'left', '2px');
  ctx.font = `bold 26px ${FONT}`;
  text(ctx, fit(ctx, data.baggage || 'As per airline rules', 490), 86, infoY + 82, 26, INK, 'bold');
  rr(ctx, 640, infoY, 540, 110, 16);
  ctx.fillStyle = SAND;
  ctx.fill();
  text(ctx, 'NOTES', 666, infoY + 38, 17, MUTED, 'bold', 'left', '2px');
  ctx.font = `22px ${FONT}`;
  text(ctx, fit(ctx, data.notes || '-', 490), 666, infoY + 82, 22, INK);
  y = infoY + 150;

  // Important information
  text(ctx, 'BEFORE YOU TRAVEL', 60, y, 20, MUTED, 'bold', 'left', '3px');
  y += 20;
  [
    'Carry your original passport or CNIC. The name on the ticket must match it exactly.',
    'Reach the airport early. Check-in times and baggage rules are set by the airline.',
    'Changes and refunds follow the airline fare rules. Message us before you travel if anything looks wrong.',
  ].forEach((line) => {
    y += 40;
    ctx.fillStyle = YELLOW;
    ctx.beginPath();
    ctx.arc(72, y - 8, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `22px ${FONT}`;
    text(ctx, fit(ctx, line, 1080), 96, y, 22, INK);
  });

  // Footer
  const fy = H - 150;
  ctx.fillStyle = INK;
  ctx.fillRect(0, fy, W, 150);
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, fy, W, 8);
  text(ctx, 'Need help? We are here.', 60, fy + 56, 26, YELLOW, 'bold');
  text(ctx, 'WhatsApp / call  +92 333 2990779   |   tripntravel.pk', 60, fy + 96, 22, '#FFFFFF');
  text(ctx, 'Plot No. 68E, Block 2 P.E.C.H.S, Kashmir Road, Karachi', 60, fy + 128, 19, '#B5B5B5');
  text(ctx, `Track your request: tripntravel.pk/track`, W - 60, fy + 96, 20, '#B5B5B5', 'normal', 'right');

  return canvas;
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
    const m = /^(Outward|Return): (.+?) → (.+?), (.+)$/.exec(line);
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
