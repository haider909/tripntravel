import { NextRequest, NextResponse } from 'next/server';
import { confirmPayment, safepayStatus } from '@/lib/safepay.server';

// Safepay sends the customer back here after paying. The address alone proves nothing,
// so the payment is checked with Safepay before it counts.
async function back(req: NextRequest) {
  let tracker = req.nextUrl.searchParams.get('tracker') || '';
  if (!tracker && req.method === 'POST') {
    const form = await req.formData().catch(() => null);
    tracker = String(form?.get('tracker') || '');
  }
  const paid = safepayStatus().enabled && (await confirmPayment(tracker).catch((e) => (console.error(e), false)));
  const origin = process.env.SITE_URL || req.nextUrl.origin;
  return NextResponse.redirect(new URL(`/account/?payment=${paid ? 'done' : 'pending'}`, origin), 303);
}

export const GET = back;
export const POST = back;
