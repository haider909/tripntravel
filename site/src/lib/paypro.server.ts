// PayPro card payments (their hosted payment page). Server only: it uses secret keys.
// PayPro sends no "paid" notice and does not bring the customer back, so the site asks PayPro
// about each payment it opened.
import { db } from './safepay.server';
import { IS_LOCAL_MODE } from './site';

const live = () => process.env.PAYPRO_ENV === 'production';
const apiBase = () => (live() ? 'https://api.paypro.com.pk' : 'https://demoapi.paypro.com.pk');

export function payproStatus(): { enabled: boolean; test: boolean } {
  const { PAYPRO_CLIENT_ID, PAYPRO_CLIENT_SECRET, PAYPRO_MERCHANT_ID, PAYPRO_USERNAME, SUPABASE_SERVICE_ROLE_KEY } =
    process.env;
  return {
    enabled:
      !IS_LOCAL_MODE &&
      Boolean(PAYPRO_CLIENT_ID && PAYPRO_CLIENT_SECRET && PAYPRO_MERCHANT_ID && PAYPRO_USERNAME && SUPABASE_SERVICE_ROLE_KEY),
    test: !live(),
  };
}

async function send(path: string, body: unknown, token?: string): Promise<Response> {
  const res = await fetch(apiBase() + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { token } : {}) },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`PayPro ${path} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}

/** The sign-in token comes back in a response header. */
async function signIn(): Promise<string> {
  const res = await send('/v2/ppro/auth', {
    clientid: process.env.PAYPRO_CLIENT_ID,
    clientsecret: process.env.PAYPRO_CLIENT_SECRET,
  });
  const token = res.headers.get('token');
  if (!token) throw new Error('PayPro sign-in gave no token');
  return token;
}

/** PayPro answers with a list of objects, such as [{ Status }, { details }]. This merges them. */
async function answer(res: Response): Promise<Record<string, unknown>> {
  const data = (await res.json()) as unknown;
  return Object.assign({}, ...(Array.isArray(data) ? data : [data])) as Record<string, unknown>;
}

/** Asks PayPro about a payment we opened, and records it if it was paid. */
async function confirm(tracker: string, token: string): Promise<boolean> {
  const info = await answer(
    await send(
      '/v2/ppro/ggosboi',
      { userName: process.env.PAYPRO_USERNAME, Order_Id: tracker.slice(3) },
      token,
    ),
  );
  if (String(info.OrderStatus || '').toUpperCase() !== 'PAID') return false;

  const [ours] = await db<Array<{ amount: number }>>(`card_payments?select=amount&tracker=eq.${tracker}`);
  // A smaller amount than we asked for does not count.
  const paid = Number(String(info.OrderAmountPaid ?? '').replace(/,/g, ''));
  if (!ours || (paid > 0 && paid < ours.amount)) return false;

  await db('rpc/card_payment_paid', { p_tracker: tracker });
  return true;
}

/** Whether any recent PayPro payment for this booking has gone through. */
export async function checkBooking(bookingId: string): Promise<boolean> {
  const earlier = await db<Array<{ tracker: string; paid_at: string | null }>>(
    `card_payments?select=tracker,paid_at&booking_id=eq.${bookingId}&tracker=like.pp_*&order=created_at.desc&limit=5`,
  );
  if (!earlier.length) return false;
  if (earlier.some((p) => p.paid_at)) return true;
  const token = await signIn();
  for (const { tracker } of earlier) {
    if (await confirm(tracker, token).catch((e) => (console.error(e), false))) return true;
  }
  return false;
}

/** PayPro wants dates as dd/mm/yyyy, in Pakistan. */
const day = (date: Date) => date.toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi' });

/** A Pakistani mobile as 03XXXXXXXXX, or nothing (PayPro accepts no other form). */
function mobile(phone: string): string {
  const digits = phone.replace(/\D/g, '').replace(/^(00)?92/, '0').replace(/^3/, '03');
  return /^03\d{9}$/.test(digits) ? digits : '';
}

/** Creates a PayPro order for a booking and returns the page to send the customer to. */
export async function startOrder(booking: {
  id: string;
  ref: string;
  amount: number;
  lead_name?: string | null;
  phone?: string | null;
}): Promise<{ url?: string; paid?: boolean }> {
  // If an earlier attempt did go through, record it instead of charging twice.
  if (await checkBooking(booking.id)) return { paid: true };

  // Each attempt needs its own order number.
  const order = `${booking.ref}-${Date.now().toString(36)}`;
  const tracker = `pp_${order}`;
  const token = await signIn();
  await db('card_payments', { tracker, booking_id: booking.id, amount: booking.amount });

  const info = await answer(
    await send(
      '/v2/ppro/co',
      [
        { MerchantId: process.env.PAYPRO_MERCHANT_ID },
        {
          OrderNumber: order,
          OrderAmount: String(booking.amount),
          OrderDueDate: day(new Date(Date.now() + 24 * 60 * 60 * 1000)),
          OrderType: 'Service',
          IssueDate: day(new Date()),
          OrderExpireAfterSeconds: '0',
          CustomerName: booking.lead_name || 'Customer',
          CustomerMobile: mobile(booking.phone || ''),
          CustomerEmail: '',
          CustomerAddress: '',
        },
      ],
      token,
    ),
  );
  const url = new URL(String(info.Click2Pay || ''));
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.paypro.com.pk')) {
    throw new Error('PayPro gave no payment page');
  }
  return { url: url.href };
}
