import { NextRequest, NextResponse } from 'next/server';
import { confirmPayment, safepayStatus } from '@/lib/safepay.server';

// Safepay calls this when a payment happens, even if the customer closed the page.
// Nothing in the message is trusted: it only names a checkout, which we then look up with
// Safepay ourselves. So a forged call cannot mark anything paid.
export async function POST(req: NextRequest) {
  if (!safepayStatus().enabled) return NextResponse.json({ ok: false }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { data?: { tracker?: unknown } } | null;
  const tracker = typeof body?.data?.tracker === 'string' ? body.data.tracker : '';
  try {
    await confirmPayment(tracker);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ok: false }, { status: 500 }); // Safepay will try again
  }
}
