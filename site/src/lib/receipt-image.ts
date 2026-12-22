// Draws a receipt as a picture, so a customer can keep it in their gallery or send it to someone.

import { CANVAS_FONT, loadCanvasFont } from './canvas-font';

export interface ReceiptContent {
  ref: string;
  title: string;
  total: string;
  rows: Array<[string, string]>;
  footer: string[];
}

const W = 1080;
const PAD = 80;
const FONT = CANVAS_FONT;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Breaks text into lines that fit the width.
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return line ? [...lines, line] : lines;
}

export async function receiptImage(r: ReceiptContent): Promise<Blob> {
  await loadCanvasFont();
  const logo = await loadImage('/img/logo-tight.webp?v=1');
  const canvas = document.createElement('canvas');
  canvas.width = W;
  const ctx = canvas.getContext('2d')!;

  ctx.font = `700 46px ${FONT}`;
  const title = wrap(ctx, r.title, W - PAD * 2);
  // The height depends on how many lines there are; setting it also clears the canvas.
  canvas.height = 720 + title.length * 58 + r.rows.length * 82 + r.footer.length * 44;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, canvas.height);
  ctx.fillStyle = '#F5D000';
  ctx.fillRect(0, 0, W, 18);

  const text = (value: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  };

  if (logo) ctx.drawImage(logo, PAD, 70, 300, (300 * logo.height) / logo.width);
  else text('TripnTravel.pk', PAD, 130, `700 52px ${FONT}`, '#12130F');

  ctx.fillStyle = '#E3F5EA';
  ctx.beginPath();
  ctx.roundRect(W - PAD - 170, 88, 170, 66, 33);
  ctx.fill();
  text('PAID', W - PAD - 85, 133, `700 32px ${FONT}`, '#146C43', 'center');

  let y = 290;
  text('TOTAL PAID', W / 2, y, `700 28px ${FONT}`, '#6B6B6B', 'center');
  text(r.total, W / 2, (y += 90), `700 84px ${FONT}`, '#12130F', 'center');
  text(`Receipt ${r.ref}`, W / 2, (y += 60), `500 32px ${FONT}`, '#6B6B6B', 'center');

  const rule = (at: number, dashed = false) => {
    ctx.strokeStyle = '#DEDBD2';
    ctx.lineWidth = 2;
    ctx.setLineDash(dashed ? [12, 10] : []);
    ctx.beginPath();
    ctx.moveTo(PAD, at);
    ctx.lineTo(W - PAD, at);
    ctx.stroke();
  };
  rule((y += 50), true);

  y += 30;
  for (const line of title) text(line, PAD, (y += 58), `700 46px ${FONT}`, '#12130F');
  y += 30;
  for (const [name, value] of r.rows) {
    y += 82;
    text(name, PAD, y - 18, `500 34px ${FONT}`, '#6B6B6B');
    text(value, W - PAD, y - 18, `700 34px ${FONT}`, '#12130F', 'right');
    rule(y + 10);
  }

  y += 80;
  for (const line of r.footer) text(line, W / 2, (y += 44), `500 28px ${FONT}`, '#6B6B6B', 'center');

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not make the picture'))), 'image/png'),
  );
}
