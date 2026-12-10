'use client';

import React, { useState } from 'react';
import { SITE } from '@/lib/site';
import type { PortalTools } from './types';

// Accepts 0333 2990779, +92 333 2990779 and the like, and writes it one way.
function tidyPhone(typed: string): string | null {
  const local = typed.replace(/\D/g, '').replace(/^(0092|92|0)/, '');
  return /^\d{10}$/.test(local) ? `+92 ${local.slice(0, 3)} ${local.slice(3)}` : null;
}

export function BusinessPhonePanel({ tools }: { tools: PortalTools }) {
  const [phone, setPhone] = useState<string>(SITE.phone);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void tools.run(async () => {
      const next = tidyPhone(phone);
      if (!next) throw new Error('Enter a Pakistani mobile number, like 0333 2990779.');
      await tools.db('business_settings?on_conflict=id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { id: true, phone: next, updated_at: new Date().toISOString() },
      });
      setPhone(next);
      await tools.log('business phone number changed');
      tools.saved('Phone number saved. The website shows it within a minute or two.');
    });
  };

  return (
    <details className="box newsletter-panel">
      <summary>Business phone and WhatsApp number</summary>
      <p className="note">
        Shown on the website, e-tickets, receipts and emails. Only the owner can see and change this.
      </p>
      <form onSubmit={save}>
        <label>
          Phone number
          <input type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <div className="actions">
          <button type="submit" className="btn">
            Save phone number
          </button>
        </div>
      </form>
    </details>
  );
}
