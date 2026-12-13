// Safepay card payments (hosted checkout). Server only: it uses secret keys.
// The customer types their card on Safepay's page, never on ours.
import { IS_LOCAL_MODE, SITE } from './site';

const live = () => process.env.SAFEPAY_ENV === 'production';
const apiBase = () => (live() ? 'https://api.getsafepay.com' : 'https://sandbox.api.getsafepay.com');
const checkoutBase = () => (live() ? 'https://getsafepay.com' : 'https://sandbox.api.getsafepay.com');

export function safepayStatus(): { enabled: boolean; test: boolean } {
  const { SAFEPAY_API_KEY, SAFEPAY_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  return {
    enabled: !IS_LOCAL_MODE && Boolean(SAFEPAY_API_KEY && SAFEPAY_SECRET_KEY && SUPABASE_SERVICE_ROLE_KEY),
    test: !live(),
  };
}

async function safepay<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  const res = await fetch(apiBase() + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-SFPY-MERCHANT-SECRET': process.env.SAFEPAY_SECRET_KEY || '',
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Safepay ${path} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

/** Database access with the service key, which skips row security. Never send it to the browser. */
export async function db<T>(path: string, body?: unknown): Promise<T> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const res = await fetch(`${SITE.supabaseUrl}/rest/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Database ${path.split('?')[0]} answered ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Asks Safepay about a checkout we opened, and records it if it was paid. */
export async function confirmPayment(tracker: string): Promise<boolean> {
  if (!/^track_[\w-]{6,80}$/.test(tracker)) return false;
  const [ours] = await db<Array<{ paid_at: string | null }>>(`card_payments?select=paid_at&tracker=eq.${tracker}`);
  if (!ours) return false;
  if (ours.paid_at) return true;

  // Safepay's documents show the state in two places, so both are read.
  const answer = await safepay<{ data?: { state?: string; tracker?: { state?: string } } }>(
    `/reporter/api/v1/payments/${tracker}`,
    undefined,
    'GET',
  );
  if ((answer.data?.tracker?.state || answer.data?.state) !== 'TRACKER_ENDED') return false;

  await db('rpc/card_payment_paid', { p_tracker: tracker });
  return true;
}

/** Opens a Safepay checkout for a booking and returns the page to send the customer to. */
export async function startCheckout(
  booking: { id: string; ref: string; amount: number },
  siteOrigin: string,
): Promise<{ url?: string; paid?: boolean }> {
  // If an earlier attempt did go through, record it instead of charging twice.
  const earlier = await db<Array<{ tracker: string }>>(
    `card_payments?select=tracker&booking_id=eq.${booking.id}&order=created_at.desc&limit=5`,
  );
  for (const { tracker } of earlier) {
    if (await confirmPayment(tracker).catch(() => false)) return { paid: true };
  }

  const session = await safepay<{ data: { tracker: { token: string } } }>('/order/payments/v3/', {
    merchant_api_key: process.env.SAFEPAY_API_KEY,
    intent: 'CYBERSOURCE',
    mode: 'payment',
    currency: 'PKR',
    amount: booking.amount * 100, // Safepay counts in paisa
    metadata: { source: 'hosted', order_id: booking.ref },
  });
  const tracker = session.data.tracker.token;
  await db('card_payments', { tracker, booking_id: booking.id, amount: booking.amount });

  const { data: tbt } = await safepay<{ data: string }>('/client/passport/v1/token');
  const query = new URLSearchParams({
    tbt,
    tracker,
    environment: live() ? 'production' : 'sandbox',
    source: 'hosted',
    redirect_url: `${siteOrigin}/api/pay/safepay/return/`,
    cancel_url: `${siteOrigin}/account/?payment=cancelled`,
    order_id: booking.ref,
  });
  return { url: `${checkoutBase()}/embedded/?${query}` };
}
