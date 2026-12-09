'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useConfirm } from '../useConfirm';
import { pickFeaturedPackages, type PackageRecord } from '@/lib/packages';
import { formatPKR, todayIso } from '@/lib/site';
import type { PortalTools } from './types';

export function NewsletterPanel({ rows, tools }: { rows: PackageRecord[]; tools: PortalTools }) {
  const [confirm, confirmDialog] = useConfirm();
  const [subs, setSubs] = useState<number | null>(null);
  const [intro, setIntro] = useState('');
  const [picked, setPicked] = useState<string[] | null>(null);

  const active = useMemo(() => rows.filter((p) => p.active), [rows]);
  const suggested = useMemo(
    () => pickFeaturedPackages(active, todayIso()).map((p) => p.id),
    [active],
  );
  const chosen = picked ?? suggested;

  useEffect(() => {
    let live = true;
    tools
      .db<number>('rpc/newsletter_stats', { method: 'POST', body: {} })
      .then((n) => live && setSubs(Number(n)))
      .catch(() => live && setSubs(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load the count once
  }, []);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const base = prev ?? suggested;
      return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    });

  const send = () =>
    void tools.run(async () => {
      if (!chosen.length) throw new Error('Choose at least one package.');
      if (!subs) throw new Error('Nobody has confirmed a subscription yet.');
      const ok = await confirm(
        `Email ${chosen.length} package${chosen.length === 1 ? '' : 's'} to ${subs} subscriber${subs === 1 ? '' : 's'}? This cannot be undone.`,
        { confirmLabel: 'Send newsletter' },
      );
      if (!ok) return;
      const n = await tools.db<number>('rpc/send_featured_newsletter', {
        method: 'POST',
        body: { p_ids: chosen, p_intro: intro.trim() || null },
      });
      await tools.log(`newsletter sent to ${n}`);
      tools.saved(`Sent to ${n} subscriber${Number(n) === 1 ? '' : 's'}.`);
    });

  return (
    <details className="box newsletter-panel">
      {confirmDialog}
      <summary>
        Email featured packages to subscribers
        {subs !== null ? ` (${subs} subscriber${subs === 1 ? '' : 's'})` : ''}
      </summary>
      <p className="note">
        Only people who confirmed their subscription get this, and every email has an unsubscribe
        link. We suggest the same packages the home page features.
      </p>
      <fieldset className="news-pick">
        <legend>Packages to include</legend>
        {active.length ? (
          active.map((p) => (
            <label key={p.id} className="news-opt">
              <input type="checkbox" checked={chosen.includes(p.id)} onChange={() => toggle(p.id)} />
              <span>
                {p.title} <small>from {formatPKR(p.price)}</small>
              </span>
            </label>
          ))
        ) : (
          <p className="note">No packages are showing to customers.</p>
        )}
      </fieldset>
      <label>
        Short message at the top (optional)
        <textarea rows={2} maxLength={300} value={intro} onChange={(e) => setIntro(e.target.value)} />
      </label>
      <button type="button" className="btn" onClick={send}>
        Send to subscribers
      </button>
    </details>
  );
}
