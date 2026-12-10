'use client';

import { useEffect, useState } from 'react';
import { asCustomer, getCustomerSession } from './auth';
import { IS_LOCAL_MODE } from './site';

/** Whether card payment is switched on (the keys are set on the server). */
export function useCardPayment(): { enabled: boolean; test: boolean } {
  const [status, setStatus] = useState({ enabled: false, test: false });
  useEffect(() => {
    if (IS_LOCAL_MODE) return;
    fetch('/api/pay/safepay/')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setStatus(data))
      .catch(() => {});
  }, []);
  return status;
}

/** Sends the customer to Safepay to pay for a booking. */
export async function payByCard(bookingId: string): Promise<void> {
  await asCustomer('/auth/v1/user'); // renews an old sign-in first
  const token = getCustomerSession()?.token;
  if (!token) throw new Error('Please sign in again.');
  const res = await fetch('/api/pay/safepay/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ bookingId }),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; paid?: boolean; message?: string };
  if (data.paid) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload shows the paid booking
    window.location.assign('/account/?payment=done');
    return;
  }
  if (!res.ok || !data.url) throw new Error(data.message || 'Card payment could not be started.');
  window.location.assign(data.url);
}
