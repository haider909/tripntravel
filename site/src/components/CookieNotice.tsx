'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const KEY = 'tt-cookies';

/** Asks once about cookies and remembers the answer on this device. Fixed to the bottom, so it never moves the page. */
export function CookieNotice() {
  const pathname = usePathname();
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY)) return;
    } catch {
      return;
    }
    // Waits a moment, so the page itself is what loads first.
    const timer = setTimeout(() => setShow(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  if (!show || pathname.startsWith('/admin')) return null;

  const choose = (answer: 'accepted' | 'declined') => {
    try {
      localStorage.setItem(KEY, answer);
    } catch {
      // private browsing: it will ask again next time
    }
    setShow(false);
  };

  return (
    <div className="cookie-note" role="region" aria-label="Cookies">
      <p>
        We use cookies to run the site and remember your choices. <Link href="/privacy/">Privacy</Link>
      </p>
      <div>
        <button type="button" className="btn" onClick={() => choose('accepted')}>
          Accept
        </button>
        <button type="button" className="btn ghost" onClick={() => choose('declined')}>
          Decline
        </button>
      </div>
    </div>
  );
}
