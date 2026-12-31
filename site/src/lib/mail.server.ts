import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import { getLocalDb, resolveUploadDir } from './local-db';
import { inMaintenance } from './maintenance.server';
import { needsTicket, ticketPaths } from './tickets';

/**
 * Emails sent by the site itself (own-server mode). It replaces the mail functions that ran inside Supabase,
 * with the same template and the same wording. Settings come from the server's environment:
 * SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (like "TripnTravel <no-reply@tripntravel.pk>")
 * and STAFF_ALERT_TO (addresses separated by commas).
 */

const SITE_URL = (process.env.SITE_URL || 'https://tripntravel.pk').replace(/\/$/, '');
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function mailReady(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transport: Transporter | null = null;
function getTransport(): Transporter {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

function esc(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function businessPhone(): string {
  try {
    const row = getLocalDb().prepare('SELECT phone FROM business_settings WHERE id = 1').get() as { phone: string } | undefined;
    return row?.phone || '+92 333 2990779';
  } catch {
    return '+92 333 2990779';
  }
}

const FONT_FACE = "@font-face{font-family:'League Spartan';src:url(https://tripntravel.pk/fonts/LeagueSpartan-Variable.ttf) format('truetype');font-weight:200 900}";
const FONT = "font-family:'League Spartan',Arial,Helvetica,sans-serif";
const ADDRESS = 'Plot No. 68E, Block 2 P.E.C.H.S, Kashmir Road, Karachi';

// Mail apps that support a dark look use these colours. The logo keeps its white strip, so it always shows.
const DARK = `@media (prefers-color-scheme:dark){.bg{background:#12130F!important}.card{background:#1D1E19!important;border-color:#33342D!important}.box{background:#282923!important}.ink{color:#F6F4EE!important}.soft{color:#B9B8B0!important}.line{border-color:#33342D!important}}`;

export interface MailCard {
  title: string;
  /** "Karachi | 7 Days | departs 10 Jan 2027" */
  line: string;
  price: string;
  url: string;
  image?: string;
}

export interface MailParts {
  to: string;
  subject: string;
  headline: string;
  message: string;
  button: string;
  url: string;
  /** The booking or request number. Account emails have none. */
  ref?: string;
  alert?: boolean;
  /** Details of the trip, shown under the message. */
  rows?: Array<[string, string]>;
  /** Newsletter only: one card for each package. */
  cards?: MailCard[];
  footer?: string;
  /** Newsletter only: the address mail apps call when someone presses their own Unsubscribe button, and the link people can press. */
  unsubscribe?: { oneClick: string; page: string };
  /** Files from the private customer folder, like "<user id>/tickets/TT-….pdf". */
  attach?: string[];
}

const html = (parts: Array<string | false | undefined>) => parts.filter(Boolean).join('\n');

/** The first sentence: what the inbox shows next to the subject. */
const previewOf = (message: string) => (/^[^\n]+?[.!?](?=\s|$)/.exec(message)?.[0] || message.split('\n')[0]).slice(0, 110);

function rowsHtml(rows: Array<[string, string]>): string {
  return rows
    .map(([k, v]) => `<tr><td class="soft line" valign="top" style="padding:9px 14px 9px 0;border-bottom:1px solid #EEEBE2;color:#5E5E5E;font-size:14px;line-height:1.45;white-space:nowrap">${esc(k)}</td><td class="ink line" align="right" style="padding:9px 0;border-bottom:1px solid #EEEBE2;color:#12130F;font-size:14px;line-height:1.45;font-weight:700">${esc(v)}</td></tr>`)
    .join('');
}

function cardHtml(c: MailCard): string {
  return `<table role="presentation" class="card line" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border:1px solid #E4E1D8;border-radius:14px;background:#ffffff"><tr>
${c.image ? `<td width="132" valign="top" style="padding:14px 0 14px 14px"><a href="${esc(c.url)}"><img src="${esc(c.image)}" width="118" alt="" style="display:block;width:118px;height:auto;border:0;border-radius:10px"></a></td>` : ''}
<td valign="top" align="left" style="padding:14px 16px">
<div class="ink" style="font-size:17px;line-height:1.3;font-weight:800;color:#12130F">${esc(c.title)}</div>
<div class="soft" style="padding:5px 0 8px;font-size:13px;line-height:1.5;color:#5E5E5E">${esc(c.line)}</div>
<div class="ink" style="padding:0 0 12px;font-size:16px;font-weight:800;color:#12130F">${esc(c.price)}</div>
<a href="${esc(c.url)}" style="display:inline-block;background:#F5D000;color:#12130F;font-weight:800;font-size:14px;text-decoration:none;padding:11px 20px;border-radius:10px">View trip</a>
</td></tr></table>`;
}

/** The branded email. Exported so it can be looked at without sending it. */
export function mailHtml(m: MailParts): string {
  const phone = businessPhone();
  const accent = m.alert ? '#D64545' : '#F5D000';
  const footer = m.footer || 'You got this email because of a request or booking on tripntravel.pk.';
  return html([
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(m.subject)}</title>
<style>${FONT_FACE}${DARK}</style>
</head>
<body class="bg" style="margin:0;padding:0;background:#F6F4EE;${FONT};color:#12130F">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(previewOf(m.message))}${'&#847;&zwnj;&nbsp;'.repeat(60)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F4EE;padding:28px 12px">
<tr><td align="center">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #E4E1D8">
<tr><td align="center" bgcolor="#ffffff" style="padding:26px 24px 20px;background:#ffffff">
<a href="https://tripntravel.pk/"><img src="https://tripntravel.pk/img/logo-mail.png" width="210" alt="TripnTravel.pk - Travel Smart, Travel with Us" style="display:block;border:0;height:auto;width:210px;max-width:210px"></a>
</td></tr>
<tr><td style="height:6px;line-height:6px;font-size:0;background:${accent}">&nbsp;</td></tr>
<tr><td align="center" style="padding:32px 28px 8px">
<span style="display:inline-block;background:${m.alert ? '#FDE3E3' : '#FFF3B0'};color:#12130F;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:6px 14px;border-radius:999px">${m.alert ? 'Important update' : m.cards ? 'Trips' : 'TripnTravel update'}</span>
<h1 class="ink" style="margin:18px 0 12px;font-size:28px;line-height:1.2;color:#12130F">${esc(m.headline)}</h1>
<p class="soft" style="margin:0 auto;max-width:440px;font-size:16px;line-height:1.6;color:#5E5E5E;white-space:pre-line">${esc(m.message)}</p>
</td></tr>`,
    m.ref && `<tr><td align="center" style="padding:20px 28px 4px">
<table role="presentation" class="box" cellpadding="0" cellspacing="0" style="background:#F6F4EE;border-radius:12px"><tr><td style="padding:12px 22px;text-align:center">
<div class="soft" style="font-size:11px;letter-spacing:1px;text-transform:uppercase;line-height:1.6;color:#6B6B6B">Reference</div>
<div class="ink" style="font-size:20px;line-height:1.3;font-weight:800;letter-spacing:2px;color:#12130F">${esc(m.ref)}</div>
</td></tr></table>
</td></tr>`,
    Boolean(m.rows?.length) && `<tr><td style="padding:14px 32px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rowsHtml(m.rows!)}</table></td></tr>`,
    Boolean(m.cards?.length) && `<tr><td style="padding:18px 20px 0">${m.cards!.map(cardHtml).join('')}</td></tr>`,
    `<tr><td align="center" style="padding:20px 28px 10px">
<a href="${esc(m.url)}" style="display:inline-block;background:#F5D000;color:#12130F;font-weight:800;font-size:16px;text-decoration:none;padding:15px 34px;border-radius:12px">${esc(m.button)}</a>
</td></tr>
<tr><td align="center" class="soft" style="padding:8px 28px 30px;font-size:12px;color:#6B6B6B;line-height:1.5">
Button not working? <a href="${esc(m.url)}" class="soft" style="color:#6B6B6B">Open this link</a>.
</td></tr>
<tr><td align="center" style="background:#12130F;padding:22px 28px;font-size:13px;line-height:1.7;color:#D8D8D8">
<b style="color:#F5D000">Need help?</b><br>
<a href="https://wa.me/${phone.replace(/\D/g, '')}" style="color:#ffffff;font-weight:700">WhatsApp</a> &nbsp;|&nbsp; <a href="tel:+${phone.replace(/\D/g, '')}" style="color:#ffffff;font-weight:700">${esc(phone)}</a><br>
<span style="color:#B5B5B5">${ADDRESS}</span>
</td></tr>
</table>
<p class="soft" style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#6B6B6B">${esc(footer)}${m.unsubscribe ? `<br><a href="${esc(m.unsubscribe.page)}" class="soft" style="color:#6B6B6B;text-decoration:underline">Unsubscribe</a>` : ''}</p>
</td></tr>
</table>
</body>
</html>`,
  ]);
}

/** The same email as plain words, for mail apps that show no design and for spam filters that expect it. */
export function mailText(m: MailParts): string {
  return [
    m.headline, m.message,
    m.ref && `Reference: ${m.ref}`,
    m.rows?.map(([k, v]) => `${k}: ${v}`).join('\n'),
    ...(m.cards || []).map((c) => `${c.title}\n${c.line}\n${c.price}\n${c.url}`),
    `${m.button}: ${m.url}`,
    `Need help? WhatsApp or call ${businessPhone()}\n${ADDRESS}`,
    m.footer || 'You got this email because of a request or booking on tripntravel.pk.',
    m.unsubscribe && `Unsubscribe: ${m.unsubscribe.page}`,
  ].filter(Boolean).join('\n\n');
}

interface Letter {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** One path in emails kept from before several files were possible. */
  attach?: string | string[];
}

/** Mail servers refuse very large emails, so the files of one email stay under this together. */
const MAX_ATTACHED = 15 * 1024 * 1024;

/** The files on disk behind private customer paths. One that is missing, outside that folder or too much for an email is left out. */
function attachmentsOf(attach: string | string[] | undefined): Array<{ filename: string; path: string }> {
  const list = typeof attach === 'string' ? [attach] : attach || [];
  const root = path.join(resolveUploadDir(), 'documents');
  const out: Array<{ filename: string; path: string }> = [];
  let total = 0;
  list.forEach((rel, i) => {
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return;
    const { size } = fs.statSync(file);
    if (total + size > MAX_ATTACHED) return;
    total += size;
    const name = /TT-[A-Z0-9]{6}/.exec(rel)?.[0] || 'tripntravel';
    out.push({ filename: `ticket-${name}${list.length > 1 ? `-${i + 1}` : ''}${path.extname(file)}`, path: file });
  });
  return out;
}

async function post(l: Letter): Promise<void> {
  const files = attachmentsOf(l.attach);
  await getTransport().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: l.to,
    subject: l.subject,
    html: l.html,
    text: l.text,
    headers: l.headers,
    ...(files.length ? { attachments: files } : {}),
  });
}

const reason = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 300);
const RETRY_DAYS = 3;
const MAX_TRIES = 10;

/**
 * Sends an email about a booking or request and writes down how it went. One that fails stays in mail_log and is
 * tried again: after a few minutes, by the daily jobs, or when staff press "Send again".
 */
async function deliver(l: Letter, ref: string): Promise<boolean> {
  const db = getLocalDb();
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO mail_log (id, ref, email, subject, letter, status, tries, updated_at) VALUES (?, ?, ?, ?, ?, 'sending', 0, ?)")
    .run(id, ref, l.to, l.subject, JSON.stringify(l), new Date().toISOString());
  const ok = await tryLetter(id, l);
  if (!ok) retrySoon();
  return ok;
}

async function tryLetter(id: string, l: Letter): Promise<boolean> {
  const db = getLocalDb();
  db.prepare("UPDATE mail_log SET status = 'sending', tries = tries + 1, updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
  try {
    await post(l);
    // Sent: only the subject is kept, not the words.
    db.prepare("UPDATE mail_log SET status = 'sent', letter = '', error = '', updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
    return true;
  } catch (err) {
    console.error('mail failed:', reason(err));
    db.prepare("UPDATE mail_log SET status = 'failed', error = ?, updated_at = ? WHERE id = ?").run(reason(err), new Date().toISOString(), id);
    return false;
  }
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryWait = 5;
function retrySoon() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    retryWait = Math.min(retryWait * 3, 120);
    void retryMail().then((left) => {
      if (left) retrySoon();
      else retryWait = 5;
    });
  }, retryWait * 60 * 1000);
  retryTimer.unref?.();
}

let retrying = false;
/** Tries the emails that failed in the last 3 days once more (or only those of one booking). Says how many are still waiting. */
export async function retryMail(ref?: string): Promise<number> {
  // Closed for the move: the new server sends these, so nobody gets an email twice.
  if (!mailReady() || inMaintenance()) return 0;
  // Another round is running: say something is still waiting, so the timer looks again later.
  if (retrying) return 1;
  retrying = true;
  let left = 0;
  try {
    const db = getLocalDb();
    const since = new Date(Date.now() - RETRY_DAYS * 24 * 60 * 60 * 1000).toISOString();
    // "sending" for ten minutes means the site stopped in the middle.
    const stuck = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const rows = db
      .prepare(`SELECT id, letter FROM mail_log WHERE letter <> '' AND (status = 'failed' OR (status = 'sending' AND updated_at < ?))
        AND ${ref ? 'ref = ?' : 'created_at > ? AND tries < ' + MAX_TRIES} ORDER BY created_at LIMIT 50`)
      .all(stuck, ref ?? since) as Array<{ id: string; letter: string }>;
    for (const row of rows) if (!(await tryLetter(row.id, JSON.parse(row.letter) as Letter))) left += 1;
    db.prepare('DELETE FROM mail_log WHERE created_at < ?').run(new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString());
  } catch (err) {
    console.error('mail retry failed:', reason(err));
  } finally {
    retrying = false;
  }
  return left;
}

/** The emails that did not go out in the last two weeks, by booking or request number. */
export function unsentMail(refs: string[]): Map<string, string> {
  if (!refs.length) return new Map();
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const rows = getLocalDb()
    .prepare(`SELECT ref, subject FROM mail_log WHERE status = 'failed' AND created_at > ? AND ref IN (${refs.map(() => '?').join(',')}) ORDER BY created_at`)
    .all(since, ...refs) as Array<{ ref: string; subject: string }>;
  return new Map(rows.map((r) => [r.ref, r.subject]));
}

const letterOf = (m: MailParts): Letter => ({
  to: m.to, subject: m.subject, html: mailHtml(m), text: mailText(m), attach: m.attach,
  headers: m.unsubscribe
    ? { 'List-Unsubscribe': `<${m.unsubscribe.oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
    : undefined,
});

/**
 * Sends one branded email. It never throws: a mail problem must not stop a booking or a request. True when it was sent.
 * Emails with a booking number are kept and tried again when they fail. Account emails (password and sign-up links)
 * and the newsletter are never written down.
 */
export async function sendMail(m: MailParts): Promise<boolean> {
  try {
    if (!mailReady() || !m.to || !EMAIL_RE.test(m.to)) return false;
    if (m.ref) return await deliver(letterOf(m), m.ref);
    await post(letterOf(m));
    return true;
  } catch (err) {
    console.error('mail failed:', reason(err));
    return false;
  }
}

/** What the email says about the trip: from the booking, or from the request when it is not a booking yet. */
function tripRows(ref: string, event: string): Array<[string, string]> {
  const db = getLocalDb();
  const b = db.prepare('SELECT id, product_title, travel_date, travellers, amount FROM bookings WHERE ref = ?').get(ref) as
    | { id: string; product_title: string; travel_date: string | null; travellers: number; amount: number }
    | undefined;
  if (!b) {
    const q = db.prepare('SELECT service, details FROM quote_requests WHERE ref = ?').get(ref) as { service: string | null; details: string | null } | undefined;
    return q?.service && q.service !== 'Refund' ? [['Request', q.details?.split('\n')[0].slice(0, 120) || q.service]] : [];
  }
  const rows: Array<[string, string]> = [
    ['Trip', b.product_title], ['Travel date', longDate(b.travel_date)], ['Travellers', String(b.travellers)],
    ['Price', b.amount > 0 ? `PKR ${b.amount.toLocaleString('en-US')}` : ''],
  ];
  if (event === 'price_ready') {
    const offer = db.prepare('SELECT options FROM booking_offers WHERE booking_id = ?').get(b.id) as { options: string } | undefined;
    try {
      (JSON.parse(offer?.options || '[]') as Array<{ text: string; price: number }>).forEach((o, i) =>
        rows.push([`Option ${i + 1}`, `${o.text}: PKR ${Number(o.price).toLocaleString('en-US')}`]));
    } catch { /* the options are in My account */ }
  }
  return rows.filter(([, v]) => v);
}

/** The ticket files staff last saved for this booking, and whether they are flight tickets or other documents. */
function ticketOf(ref: string): { files: string[]; flight: boolean } {
  const row = getLocalDb()
    .prepare('SELECT o.ticket_path, o.ticket_files, b.product_type, b.product_title FROM bookings b LEFT JOIN booking_offers o ON b.id = o.booking_id WHERE b.ref = ?')
    .get(ref) as { ticket_path: string | null; ticket_files: string | null; product_type: string; product_title: string } | undefined;
  if (!row) return { files: [], flight: true };
  let files: string[] = [];
  try {
    files = JSON.parse(row.ticket_files || '[]') as string[];
  } catch { /* the first file is in ticket_path */ }
  return { files: ticketPaths({ ticket_path: row.ticket_path, ticket_files: files }), flight: needsTicket(row.product_type, row.product_title) };
}

export type CustomerEvent =
  | 'received' | 'order_placed' | 'price_ready' | 'payment_received' | 'payment_problem' | 'confirmed' | 'ticket_ready'
  | 'cancelled' | 'refund_received' | 'refund_done' | 'refund_declined'
  | 'flight_delayed' | 'flight_cancelled' | 'flight_changed' | 'review_request';

/** The emails customers get about their request or booking (same wording as before). */
export async function emailCustomer(to: string | null | undefined, event: CustomerEvent, ref: string, note?: string | null, link?: string | null): Promise<void> {
  if (!to) return;
  let subject: string;
  let head: string;
  let msg: string;
  let btn = 'Open My account';
  let attach: string[] = [];
  const ticket = event === 'confirmed' || event === 'ticket_ready' ? ticketOf(ref) : { files: [], flight: true };
  const several = ticket.files.length > 1;
  const paper = ticket.flight ? (several ? 'tickets' : 'e-ticket') : 'documents';
  const are = several || !ticket.flight ? 'are' : 'is';
  let url = `${SITE_URL}/notice/?e=${encodeURIComponent(event)}&ref=${encodeURIComponent(ref)}`;
  switch (event) {
    case 'received':
      subject = `We have your request ${ref}`; head = 'We have your request';
      msg = 'Thank you. Our team is checking availability and will come back to you with the details. Nothing is charged until you confirm.';
      break;
    case 'order_placed':
      subject = `Your order ${ref}`; head = 'We have your order';
      msg = 'Thank you. Open My account to see how to pay. Your booking is confirmed once the payment is checked.';
      break;
    case 'price_ready':
      subject = `Your price is ready ${ref}`; head = 'Your price is ready';
      msg = 'We have added the options for your booking. Open My account to compare them, choose one and pay.';
      break;
    case 'payment_received':
      subject = `We got your payment receipt ${ref}`; head = 'We are checking your payment';
      msg = 'Your receipt is with our team. We will confirm your booking as soon as the payment is checked.';
      break;
    case 'payment_problem':
      subject = `Please check your payment ${ref}`; head = 'We could not confirm your payment';
      msg = `${note || 'We could not match your payment.'} Open My account to see the details and send a new receipt.`;
      break;
    case 'confirmed':
      subject = `Booking confirmed ${ref}`; head = 'Your booking is confirmed';
      msg = link
        ? `Everything is booked. Your ${paper} ${are} ready. The button works for 7 days, and you can always download everything again in My account.`
        : `Everything is booked. We will email you again as soon as your ${paper} ${are} ready. You will also find everything in My account.`;
      if (link) { btn = `View your ${paper}`; url = link; attach = ticket.files; }
      break;
    case 'ticket_ready':
      subject = `Your ${paper} ${are} ready ${ref}`; head = `Your ${paper} ${are} ready`;
      msg = `Check the names and ${ticket.flight ? 'flight times' : 'dates'} once more. The button works for 7 days, and you can always download everything again in My account.`;
      if (link) { btn = `View your ${paper}`; url = link; attach = ticket.files; }
      break;
    case 'cancelled':
      subject = `Booking cancelled ${ref}`; head = 'Your booking was cancelled';
      msg = 'This booking is now cancelled. If you did not expect this, please message us right away.';
      break;
    case 'refund_received':
      subject = `We have your refund request ${ref}`; head = 'We have your refund request';
      msg = 'Our team will review it and contact you before anything is returned. Refunds depend on airline, hotel or visa rules and can include fees.';
      btn = 'Track your request';
      break;
    case 'refund_done':
      subject = `Your refund has been processed ${ref}`; head = 'Your refund has been processed';
      msg = 'We have sent your refund. Bank transfers usually show up within a few working days.';
      btn = 'Track your request';
      break;
    case 'refund_declined':
      subject = `About your refund request ${ref}`; head = 'About your refund request';
      msg = 'We could not approve this refund request as sent. Message us and we will explain and look at other options.';
      btn = 'Track your request';
      break;
    case 'flight_delayed':
    case 'flight_cancelled':
    case 'flight_changed':
      subject = `${event === 'flight_delayed' ? 'Flight delayed ' : event === 'flight_cancelled' ? 'Flight cancelled ' : 'Flight schedule changed '}${ref}`;
      head = event === 'flight_delayed' ? 'Your flight is delayed' : event === 'flight_cancelled' ? 'Your flight was cancelled' : 'Your flight schedule changed';
      msg = note || 'The details are in My account.';
      break;
    case 'review_request':
      subject = `How was our service? ${ref}`; head = 'Tell us how it went';
      msg = 'Thank you for booking with us. Open My account, find this booking and press Rate your trip. You can add your photo too.';
      btn = 'Write a review'; url = `${SITE_URL}/account/`;
      break;
    default:
      return;
  }
  const alert = ['payment_problem', 'cancelled', 'refund_declined', 'flight_delayed', 'flight_cancelled', 'flight_changed'].includes(event);
  try {
    const attached = attachmentsOf(attach).length;
    if (attached && attached < attach.length) msg += ' Some files were too large to attach, so open those with the button or in My account.';
    else if (attached) msg += ` ${are === 'are' ? 'They are' : 'It is'} also attached to this email.`;
    await sendMail({ to, subject, headline: head, message: msg, button: btn, url, ref, alert, rows: tripRows(ref, event), attach });
  } catch (err) {
    console.error('mail failed:', reason(err));
  }
}

/** Every owner hears when the account customers pay into changes, so nobody can swap it quietly. */
export async function notifyBankChange(who: string, endings: Array<[string, string]>): Promise<void> {
  const owners = getLocalDb()
    .prepare('SELECT u.email FROM profiles p JOIN users u ON u.id = p.id WHERE p.is_admin = 1 AND p.is_owner = 1')
    .all() as Array<{ email: string }>;
  const when = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' });
  for (const { email } of owners) {
    await sendMail({
      to: email, subject: 'TripnTravel: payment details changed', headline: 'The payment details were changed',
      message: 'Customers now pay into the account below. If you did not expect this, open the staff portal at once, correct the details and check who has owner access.',
      button: 'Open the staff portal', url: `${SITE_URL}/admin/`, alert: true,
      rows: [['Changed by', who], ['When', when], ...(endings.length ? endings : [['Details', 'all removed'] as [string, string]])],
      footer: 'Every owner of tripntravel.pk gets this email when the payment details change.',
    });
  }
}

/** Tells the staff (STAFF_ALERT_TO) that something new came in. */
export async function notifyStaff(what: 'New booking' | 'New request' | 'Payment receipt', ref: string | null | undefined): Promise<void> {
  const list = (process.env.STAFF_ALERT_TO || '').split(',').map((a) => a.trim()).filter(Boolean);
  const r = ref || 'no reference';
  for (const to of list) {
    await sendMail({
      to, subject: `TripnTravel: ${what} ${r}`, headline: `${what} received`,
      message: 'Please open the staff portal to see the details and reply to the customer.',
      button: 'Open the staff portal', url: `${SITE_URL}/admin/`, ref: r, rows: ref ? tripRows(ref, what) : [], footer: 'Staff alert from tripntravel.pk.',
    });
  }
}

export interface ReceiptBooking {
  ref: string; lead_name: string; phone: string; travel_date: string | null; travellers: number;
  amount: number; payment_method: string | null; product_title: string; details: Record<string, unknown>;
}

function longDate(iso: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** The "Paid" receipt email sent when a booking with a price becomes confirmed. */
export async function sendReceipt(to: string | null | undefined, b: ReceiptBooking): Promise<void> {
  try {
    if (!mailReady() || !to || !EMAIL_RE.test(to)) return;
    const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' });
    const rows: Array<[string, string]> = [
      ['Name', b.lead_name], ['Mobile', b.phone], ['Travel date', longDate(b.travel_date)], ['Travellers', String(b.travellers)],
      ['Coupon', String(b.details?.coupon ?? '')], ['Paid by', b.payment_method || ''], ['Date', today],
    ];
    const lines = rows
      .filter(([, v]) => v)
      .map(([k, v]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #EEEBE2;color:#6B6B6B">${k}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #EEEBE2;font-weight:700">${esc(v)}</td></tr>`)
      .join('');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><style>${FONT_FACE}</style></head>`
      + `<body style="margin:0;padding:24px 12px;background:#F6F4EE;font-family:'League Spartan',Arial,Helvetica,sans-serif;color:#12130F">`
      + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;border-top:6px solid #F5D000">`
      + `<tr><td style="padding:22px 28px 0"><table role="presentation" width="100%"><tr><td><img src="https://tripntravel.pk/img/logo-mail.png" width="150" alt="TripnTravel.pk" style="display:block;border:0;width:150px;height:auto"></td>`
      + `<td align="right"><span style="background:#E3F5EA;color:#146C43;font-size:13px;font-weight:700;padding:6px 14px;border-radius:999px">&#10003; Paid</span></td></tr></table></td></tr>`
      + `<tr><td align="center" style="padding:22px 28px;border-bottom:2px dashed #DEDBD2"><div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#6B6B6B;font-weight:700">Total paid</div>`
      + `<div style="font-size:34px;font-weight:800;padding:6px 0">PKR ${b.amount.toLocaleString('en-US')}</div><div style="font-size:13px;color:#6B6B6B">Receipt ${esc(b.ref)}</div></td></tr>`
      + `<tr><td style="padding:18px 28px 4px;font-size:17px;font-weight:800">${esc(b.product_title)}</td></tr>`
      + `<tr><td style="padding:0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${lines}</table></td></tr>`
      + `<tr><td align="center" style="padding:20px 28px 26px;font-size:13px;line-height:1.7;color:#6B6B6B">Thank you for travelling with us. Keep this email as your proof of payment.<br>`
      + `To save or share it as a picture, open My account on our website and press View receipt.<br>${esc(businessPhone())}<br>${ADDRESS}</td></tr></table></body></html>`;
    const text = [
      `Total paid: PKR ${b.amount.toLocaleString('en-US')}`, `Receipt ${b.ref}`, b.product_title,
      rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n'),
      'Thank you for travelling with us. Keep this email as your proof of payment.', `${businessPhone()}\n${ADDRESS}`,
    ].join('\n\n');
    await deliver({ to, subject: `Your receipt ${b.ref}`, html, text }, b.ref);
  } catch (err) {
    console.error('receipt mail failed:', err instanceof Error ? err.message : err);
  }
}

/** "All to-dos are done" email to the staff when the last open task is finished (at most once in 30 minutes). */
export async function sendTasksDigest(): Promise<void> {
  try {
    if (!mailReady()) return;
    const db = getLocalDb();
    if (db.prepare("SELECT 1 FROM staff_tasks WHERE status <> 'done' LIMIT 1").get()) return;
    const last = (db.prepare("SELECT value FROM mail_settings WHERE key = 'staff_digest_last'").get() as { value: string } | undefined)?.value;
    if (last && Date.parse(last) > Date.now() - 30 * 60 * 1000) return;
    const done = (db.prepare("SELECT COUNT(*) AS n FROM staff_tasks WHERE status = 'done'").get() as { n: number }).n;
    const tasks = db.prepare("SELECT title, assignee FROM staff_tasks WHERE status = 'done' ORDER BY created_at DESC LIMIT 25").all() as Array<{ title: string; assignee: string | null }>;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const acts = db.prepare('SELECT created_at, actor, action, ref FROM staff_activity WHERE created_at > ? ORDER BY created_at DESC LIMIT 30').all(since) as Array<{ created_at: string; actor: string; action: string; ref: string | null }>;
    const fmt = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Karachi' });
    const body = `Every to-do is done. Nothing is waiting for the team right now.\n\nDone tasks (${done}, newest 25 shown):\n${tasks.map((t) => `- ${t.title}${t.assignee ? ` (${t.assignee})` : ''}`).join('\n') || '-'}\n\nStaff activity, last 24 hours:\n${acts.map((a) => `${fmt(a.created_at)}  ${a.actor}: ${a.action}${a.ref ? ` (${a.ref})` : ''}`).join('\n') || 'No activity logged.'}`;
    db.prepare("INSERT INTO mail_settings (key, value) VALUES ('staff_digest_last', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(new Date().toISOString());
    const staff = db.prepare('SELECT u.email FROM profiles p JOIN users u ON u.id = p.id WHERE p.is_admin = 1').all() as Array<{ email: string }>;
    for (const r of staff) {
      await sendMail({
        to: r.email, subject: 'All to-dos are done', headline: 'All to-dos are done', message: body,
        button: 'Open the staff portal', url: `${SITE_URL}/admin/`,
        footer: 'Sent to TripnTravel staff when the last open to-do is completed.',
      });
    }
  } catch (err) {
    console.error('digest failed:', err instanceof Error ? err.message : err);
  }
}
