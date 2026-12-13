import { NextRequest, NextResponse } from 'next/server';
import { checkBooking, payproStatus, startOrder } from '@/lib/paypro.server';
import { safepayStatus, startCheckout } from '@/lib/safepay.server';
import { SITE } from '@/lib/site';

// Read at request time, so adding the keys does not need a rebuild.
export const dynamic = 'force-dynamic';

// PayPro is used when its keys are set, otherwise Safepay.
function status() {
  const paypro = payproStatus();
  return paypro.enabled ? { ...paypro, name: 'PayPro' } : { ...safepayStatus(), name: 'Safepay' };
}

export function GET() {
  return NextResponse.json(status());
}

const say = (message: string, status: number) => NextResponse.json({ message }, { status });

export async function POST(req: NextRequest) {
  const { enabled, name } = status();
  if (!enabled) return say('Card payment is not available yet.', 503);

  const auth = req.headers.get('authorization') || '';
  const { bookingId, check } = (await req.json().catch(() => ({}))) as { bookingId?: unknown; check?: unknown };
  if (!auth.startsWith('Bearer ')) return say('Please sign in again.', 401);
  if (typeof bookingId !== 'string' || !/^[0-9a-f-]{36}$/i.test(bookingId)) return say('Booking not found.', 404);

  // Read with the customer's own sign-in, so they can only pay a booking they can see.
  const res = await fetch(
    `${SITE.supabaseUrl}/rest/v1/bookings?select=id,ref,amount,status,lead_name,phone&id=eq.${bookingId}`,
    { headers: { apikey: SITE.supabaseKey, Authorization: auth }, cache: 'no-store' },
  );
  if (res.status === 401) return say('Please sign in again.', 401);
  const booking = res.ok ? ((await res.json()) as Array<{
        id: string;
        ref: string;
        amount: number;
        status: string;
        lead_name: string | null;
        phone: string | null;
      }>)[0] : null;
  if (!booking) return say('Booking not found.', 404);
  if (booking.status !== 'pending_payment' || !(booking.amount > 0)) {
    return say('This booking is not waiting for a payment.', 409);
  }

  try {
    // Only PayPro needs asking: Safepay tells us itself.
    if (check) return NextResponse.json({ paid: name === 'PayPro' && (await checkBooking(booking.id)) });
    return NextResponse.json(
      name === 'PayPro' ? await startOrder(booking) : await startCheckout(booking, process.env.SITE_URL || req.nextUrl.origin),
    );
  } catch (e) {
    console.error(e);
    return say('Card payment could not be started. Try again, or pay another way.', 502);
  }
}
