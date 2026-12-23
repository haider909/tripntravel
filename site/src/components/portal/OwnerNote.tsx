'use client';

import { useEffect, useState } from 'react';
import type { PortalTools } from './types';

/** Says why nobody can change the payment details or business phone when no account is the owner. */
export function OwnerNote({ tools }: { tools: PortalTools }) {
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let live = true;
    tools
      .db<unknown[]>('profiles?select=id&is_owner=eq.true&limit=1')
      .then((rows) => live && setMissing(!rows.length))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- checked once
  }, []);

  return missing ? (
    <p className="note" role="status">
      No account is set as the owner yet, so nobody can change the payment details or the business phone. Ask your
      website developer to set the owner account.
    </p>
  ) : null;
}
