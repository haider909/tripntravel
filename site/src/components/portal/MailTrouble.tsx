'use client';

import React, { useState } from 'react';
import type { PortalTools } from './types';

/** Shown on a booking or request when an email about it did not go out. The site also tries again by itself. */
export function MailTrouble({ bookingRef, subject, tools }: { bookingRef: string; subject?: string; tools: PortalTools }) {
  const [busy, setBusy] = useState(false);
  if (!subject) return null;

  const again = () =>
    void tools.run(async () => {
      setBusy(true);
      try {
        const sent = await tools.db<boolean>('rpc/retry_mail', { method: 'POST', body: { p_ref: bookingRef } });
        await tools.redraw();
        if (!sent) throw new Error('The email still did not go out. It will be tried again automatically.');
        tools.saved('Email sent.');
      } finally {
        setBusy(false);
      }
    });

  return (
    <div className="mail-trouble" role="status">
      <span>
        <b>Email not sent:</b> {subject}
      </span>
      <button type="button" className="btn ghost" disabled={busy} onClick={again}>
        {busy ? 'Please wait…' : 'Send again'}
      </button>
    </div>
  );
}
