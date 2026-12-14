'use client';

import { useEffect, useState } from 'react';
import { asCustomer, getCustomerSession } from './auth';
import { IS_LOCAL_MODE } from './site';

// Asked once per visit, however many booking cards are on the page.
let asked: Promise<{ enabled: boolean; test: boolean; name: string } | null> | null = null;

/** Whether card payment is switched on (the keys are set on the server). */
export function useCardPayment(): { enabled: boolean; test: boolean; name: string } {
  const [status, setStatus] = useState({ enabled: false, test: false, name: '' });
  useEffect(() => {
    if (IS_LOCAL_MODE) return;
    asked ??= fetch('/api/pay/card/')
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    void asked.then((data) => {
      if (data) setStatus(data);
      else asked = null; // try again next time
    });
  }, []);
  return status;
}

async function ask(body: object, staffToken?: string) {
  if (!staffToken) await asCustomer('/auth/v1/user'); // renews an old sign-in first
  const token = staffToken || getCustomerSession()?.token;
  if (!token) throw new Error('Please sign in again.');
  const res = await fetch('/api/pay/card/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; paid?: boolean; message?: string };
  return { res, data };
}

/** Asks whether a payment for this booking has gone through. Staff pass their own sign-in. */
export async function checkCardPayment(bookingId: string, staffToken?: string): Promise<boolean> {
  const { res, data } = await ask({ bookingId, check: true }, staffToken);
  if (!res.ok) throw new Error(data.message || 'Could not check the card payment.');
  return Boolean(data.paid);
}

/** Sends the customer to the payment company's page to pay for a booking. */
export async function payByCard(bookingId: string): Promise<void> {
  const { res, data } = await ask({ bookingId });
  if (data.paid) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload shows the paid booking
    window.location.assign('/account/?payment=done');
    return;
  }
  if (!res.ok || !data.url) throw new Error(data.message || 'Card payment could not be started.');
  window.location.assign(data.url);
}
