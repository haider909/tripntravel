'use client';

import { useCallback, useEffect, useState } from 'react';
import { asCustomer } from '@/lib/auth';
import { formatShortDate, IS_LOCAL_MODE, todayIso } from '@/lib/site';
import { useConfirm } from './useConfirm';

export interface SavedTraveller {
  id: string;
  name: string;
  passport_expiry: string | null;
}

const LIST = '/rest/v1/saved_travellers?select=id,name,passport_expiry&order=created_at';

export const fetchSavedTravellers = () => asCustomer<SavedTraveller[]>(LIST);

// Many countries want six months left on a passport, so warn a little before that.
function passportNote(expiry: string | null): { text: string; warn: boolean } | null {
  if (!expiry) return null;
  const days = (Date.parse(expiry) - Date.parse(todayIso())) / 86400000;
  if (days < 0) return { text: 'Passport has expired', warn: true };
  if (days < 210) return { text: `Passport expires ${formatShortDate(expiry)}. Renew it before you travel`, warn: true };
  return { text: `Passport valid till ${formatShortDate(expiry)}`, warn: false };
}

/** In My account: the people a customer books for, ready to add to a booking in one tap. */
export function SavedTravellers() {
  const [rows, setRows] = useState<SavedTraveller[] | null>(null);
  const [name, setName] = useState('');
  const [expiry, setExpiry] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [added, setAdded] = useState('');
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(() => fetchSavedTravellers().then(setRows), []);

  useEffect(() => {
    if (!IS_LOCAL_MODE) load().catch(() => setRows(null));
  }, [load]);

  // The local test database has no saved travellers.
  if (IS_LOCAL_MODE || !rows) return null;

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setProblem('');
    setAdded('');
    try {
      await action();
      await load();
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setProblem(/up to 20/.test(message) ? message : 'That did not save. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-card travellers">
      <h2>Family and friends</h2>
      <p className="note">Save the people you book for, so you do not type their names again.</p>
      {rows.length === 0 ? <p className="note">No one saved yet. Add the first person below.</p> : null}
      {rows.length ? (
        <ul>
          {rows.map((t) => {
            const note = passportNote(t.passport_expiry);
            return (
              <li key={t.id}>
                <span>
                  <b>{t.name}</b>
                  {note ? <small className={note.warn ? 'warn' : undefined}>{note.text}</small> : null}
                </span>
                <button
                  type="button"
                  className="btn ghost small"
                  disabled={busy}
                  aria-label={`Remove ${t.name}`}
                  onClick={async () => {
                    if (!(await confirm(`Remove ${t.name} from your saved people?`, { confirmLabel: 'Remove' }))) return;
                    void run(() => asCustomer(`/rest/v1/saved_travellers?id=eq.${t.id}`, { method: 'DELETE' }));
                  }}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <h3 className="add-person">Add a person</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length < 2) {
            setProblem('Enter their full name.');
            return;
          }
          void run(async () => {
            await asCustomer('/rest/v1/saved_travellers', {
              method: 'POST',
              prefer: 'return=minimal',
              body: { name: name.trim(), passport_expiry: expiry || null },
            });
            setName('');
            setExpiry('');
            setAdded(`${name.trim()} saved.`);
          });
        }}
      >
        <div className="two">
          <label>
            Full name (as on passport)
            <input
              value={name}
              maxLength={80}
              autoComplete="off"
              placeholder="For example, Ahmed Khan"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Passport expiry (optional)
            {/* A plain date box, because passports run up to ten years and the calendar stops at two. */}
            <input type="date" value={expiry} max="2099-12-31" onChange={(e) => setExpiry(e.target.value)} />
            <small className="hint">We warn you before it expires.</small>
          </label>
        </div>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Saving…' : 'Add person'}
        </button>
      </form>
      {added ? (
        <p className="sent" role="status">
          {added}
        </p>
      ) : null}
      {problem ? (
        <p className="error" role="alert">
          {problem}
        </p>
      ) : null}
      {confirmDialog}
    </div>
  );
}
