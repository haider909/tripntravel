import nodemailer, { type Transporter } from 'nodemailer';
import { getLocalDb } from './local-db';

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

const TEMPLATE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>{{subject}}</title>
<style>@font-face{font-family:'League Spartan';src:url(https://tripntravel.pk/fonts/LeagueSpartan-Variable.ttf) format('truetype');font-weight:200 900}</style>
</head>
<body style="margin:0;padding:0;background:#F6F4EE;font-family:'League Spartan',Arial,Helvetica,sans-serif;color:#12130F">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{{message}}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F4EE;padding:28px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #E4E1D8">
<tr><td align="center" style="padding:26px 24px 20px;background:#ffffff">
<a href="https://tripntravel.pk/"><img src="https://tripntravel.pk/img/logo-email.png" width="210" alt="TripnTravel.pk - Travel Smart, Travel with Us" style="display:block;border:0;height:auto;max-width:210px"></a>
</td></tr>
<tr><td style="height:6px;line-height:6px;font-size:0;background:{{accent}}">&nbsp;</td></tr>
<tr><td align="center" style="padding:34px 32px 8px">
<span style="display:inline-block;background:{{accent_soft}};color:#12130F;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:6px 14px;border-radius:999px">{{label}}</span>
<h1 style="margin:18px 0 12px;font-size:30px;line-height:1.2;color:#12130F">{{headline}}</h1>
<p style="margin:0 auto;max-width:440px;font-size:16px;line-height:1.6;color:#5E5E5E;white-space:pre-line">{{message}}</p>
</td></tr>
<tr><td align="center" style="padding:22px 32px 6px">
<table role="presentation" cellpadding="0" cellspacing="0" style="background:#F6F4EE;border-radius:12px"><tr><td style="padding:12px 22px;text-align:center">
<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8A8A8A">Reference</div>
<div style="font-size:20px;font-weight:800;letter-spacing:2px;color:#12130F">{{ref}}</div>
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:20px 32px 10px">
<a href="{{button_url}}" style="display:inline-block;background:#F5D000;color:#12130F;font-weight:800;font-size:16px;text-decoration:none;padding:15px 34px;border-radius:12px">{{button_text}}</a>
</td></tr>
<tr><td align="center" style="padding:8px 32px 32px;font-size:12px;color:#8A8A8A;line-height:1.5">
Button not working? Copy this link:<br><a href="{{button_url}}" style="color:#8A8A8A;word-break:break-all">{{button_url}}</a>
</td></tr>
<tr><td align="center" style="background:#12130F;padding:22px 28px;font-size:13px;line-height:1.7;color:#D8D8D8">
<b style="color:#F5D000">Need help?</b><br>
<a href="https://wa.me/923332990779" style="color:#ffffff;font-weight:700">WhatsApp</a> &nbsp;|&nbsp; <a href="tel:+923332990779" style="color:#ffffff;font-weight:700">+92 333 2990779</a><br>
<span style="color:#9A9A9A">Plot No. 68E, Block 2 P.E.C.H.S, Kashmir Road, Karachi</span>
</td></tr>
</table>
<p style="margin:16px 0 0;font-size:12px;color:#8A8A8A">{{footer}}</p>
</td></tr>
</table>
</body>
</html>`;

async function post(to: string, subject: string, html: string, headers?: Record<string, string>): Promise<void> {
  await getTransport().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    html,
    headers,
  });
}

export interface MailParts {
  to: string;
  subject: string;
  headline: string;
  message: string;
  button: string;
  url: string;
  ref: string;
  alert?: boolean;
  footer?: string;
  /** Newsletter only: the address mail apps call when someone presses their own Unsubscribe button. */
  unsubscribe?: string;
}

/** Sends one branded email. It never throws: a mail problem must not stop a booking or a request. True when it was sent. */
export async function sendMail(m: MailParts): Promise<boolean> {
  try {
    if (!mailReady() || !m.to || !EMAIL_RE.test(m.to)) return false;
    const values: Record<string, string> = {
      subject: m.subject,
      message: m.message,
      accent_soft: m.alert ? '#FDE3E3' : '#FFF3B0',
      accent: m.alert ? '#D64545' : '#F5D000',
      label: m.alert ? 'Important update' : 'TripnTravel update',
      headline: m.headline,
      ref: m.ref,
      button_url: m.url,
      button_text: m.button,
      footer: m.footer || 'You got this email because of a request or booking on tripntravel.pk.',
    };
    let html = TEMPLATE;
    for (const [k, v] of Object.entries(values)) html = html.split(`{{${k}}}`).join(esc(v));
    const phone = businessPhone();
    html = html.split('+92 333 2990779').join(phone).split('923332990779').join(phone.replace(/\D/g, ''));
    await post(
      m.to, m.subject, html,
      m.unsubscribe ? { 'List-Unsubscribe': `<${m.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined,
    );
    return true;
  } catch (err) {
    console.error('mail failed:', err instanceof Error ? err.message : err);
    return false;
  }
}

export type CustomerEvent =
  | 'received' | 'order_placed' | 'price_ready' | 'payment_received' | 'confirmed' | 'ticket_ready'
  | 'cancelled' | 'refund_received' | 'refund_done' | 'refund_declined'
  | 'flight_delayed' | 'flight_cancelled' | 'flight_changed' | 'review_request';

/** The emails customers get about their request or booking (same wording as before). */
export async function emailCustomer(to: string | null | undefined, event: string, ref: string, note?: string | null, link?: string | null): Promise<void> {
  if (!to) return;
  let subject: string;
  let head: string;
  let msg: string;
  let btn = 'Open My account';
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
      msg = 'We have added the options for your booking. Open My account to compare them, choose one and pay by bank transfer.';
      break;
    case 'payment_received':
      subject = `We got your payment receipt ${ref}`; head = 'We are checking your payment';
      msg = 'Your receipt is with our team. We will confirm your booking as soon as the payment is checked.';
      break;
    case 'confirmed':
      subject = `Booking confirmed ${ref}`; head = 'Your booking is confirmed';
      msg = link
        ? 'Everything is booked. Your e-ticket is ready. Open it to download or print it. The link works for 7 days, and you can always download it again in My account.'
        : 'Everything is booked. We will email you again as soon as your e-ticket is ready. It will also appear in My account.';
      if (link) { btn = 'View your e-ticket'; url = link; }
      break;
    case 'ticket_ready':
      subject = `Your e-ticket is ready ${ref}`; head = 'Your e-ticket is ready';
      msg = 'Open it to download or print it. The link works for 7 days, and you can always download it again in My account.';
      if (link) { btn = 'View your e-ticket'; url = link; }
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
  const alert = ['cancelled', 'refund_declined', 'flight_delayed', 'flight_cancelled', 'flight_changed'].includes(event);
  await sendMail({ to, subject, headline: head, message: msg, button: btn, url, ref, alert });
}

/** Tells the staff (STAFF_ALERT_TO) that something new came in. */
export async function notifyStaff(what: 'New booking' | 'New request' | 'Payment receipt', ref: string | null | undefined): Promise<void> {
  const list = (process.env.STAFF_ALERT_TO || '').split(',').map((a) => a.trim()).filter(Boolean);
  const r = ref || 'no reference';
  for (const to of list) {
    await sendMail({
      to, subject: `TripnTravel: ${what} ${r}`, headline: `${what} received`,
      message: 'Please open the staff portal to see the details and reply to the customer.',
      button: 'Open the staff portal', url: `${SITE_URL}/admin/`, ref: r, footer: 'Staff alert from tripntravel.pk.',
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
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>@font-face{font-family:'League Spartan';src:url(https://tripntravel.pk/fonts/LeagueSpartan-Variable.ttf) format('truetype');font-weight:200 900}</style></head>`
      + `<body style="margin:0;padding:24px 12px;background:#F6F4EE;font-family:'League Spartan',Arial,Helvetica,sans-serif;color:#12130F">`
      + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;border-top:6px solid #F5D000">`
      + `<tr><td style="padding:22px 28px 0"><table role="presentation" width="100%"><tr><td style="font-size:22px;font-weight:800">TripnTravel.pk</td>`
      + `<td align="right"><span style="background:#E3F5EA;color:#146C43;font-size:13px;font-weight:700;padding:6px 14px;border-radius:999px">&#10003; Paid</span></td></tr></table></td></tr>`
      + `<tr><td align="center" style="padding:22px 28px;border-bottom:2px dashed #DEDBD2"><div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#6B6B6B;font-weight:700">Total paid</div>`
      + `<div style="font-size:34px;font-weight:800;padding:6px 0">PKR ${b.amount.toLocaleString('en-US')}</div><div style="font-size:13px;color:#6B6B6B">Receipt ${esc(b.ref)}</div></td></tr>`
      + `<tr><td style="padding:18px 28px 4px;font-size:17px;font-weight:800">${esc(b.product_title)}</td></tr>`
      + `<tr><td style="padding:0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${lines}</table></td></tr>`
      + `<tr><td align="center" style="padding:20px 28px 26px;font-size:13px;line-height:1.7;color:#6B6B6B">Thank you for travelling with us. Keep this email as your proof of payment.<br>`
      + `To save or share it as a picture, open My account on our website and press View receipt.<br>${esc(businessPhone())}<br>Plot No. 68E, Block 2 P.E.C.H.S, Kashmir Road, Karachi</td></tr></table></body></html>`;
    await post(to, `Your receipt ${b.ref}`, html);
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
        button: 'Open the staff portal', url: `${SITE_URL}/admin/`, ref: 'ALL DONE',
        footer: 'Sent to TripnTravel staff when the last open to-do is completed.',
      });
    }
  } catch (err) {
    console.error('digest failed:', err instanceof Error ? err.message : err);
  }
}
