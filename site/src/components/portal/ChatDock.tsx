'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PortalChat } from './PortalChat';
import type { DbFn } from './types';
import type { VoiceApi } from './useVoiceRoom';

const OPEN_KEY = 'tt-dock-open';
const SEEN_KEY = 'tt-dock-seen';
const UNREAD_POLL_MS = 20000;

/** Messenger-style chat that floats at the bottom-right of every staff screen except the Chat tab itself. */
export function ChatDock({
  db,
  getToken,
  run,
  me,
  onStartCall,
  voice,
  onOpenFull,
}: {
  db: DbFn;
  getToken: () => Promise<string>;
  run: (action: () => Promise<void>) => Promise<void>;
  me: string;
  onStartCall: (other: string, video: boolean) => Promise<void>;
  voice: VoiceApi;
  onOpenFull: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    // The open state lives in the browser tab, so it is restored after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read stored UI state after hydration
    setOpen(sessionStorage.getItem(OPEN_KEY) === '1');
  }, []);

  const markSeen = useCallback(() => {
    sessionStorage.setItem(SEEN_KEY, new Date().toISOString());
    setUnread(0);
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    sessionStorage.setItem(OPEN_KEY, next ? '1' : '0');
    if (next) markSeen();
  };

  // While the dock is closed, count messages from colleagues that arrived since it was last open.
  useEffect(() => {
    if (open) return;
    let alive = true;
    const check = async () => {
      let since = sessionStorage.getItem(SEEN_KEY);
      if (!since) {
        since = new Date().toISOString();
        sessionStorage.setItem(SEEN_KEY, since);
      }
      try {
        const rows = await db<Array<{ id: string }>>(
          `staff_messages?select=id&kind=neq.call&sender=neq.${encodeURIComponent(me)}&created_at=gt.${encodeURIComponent(since)}&limit=50`,
        );
        if (alive) setUnread(rows.length);
      } catch {
        // offline or signed out; try again on the next tick
      }
    };
    void check();
    const id = setInterval(check, UNREAD_POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [open, db, me]);

  return (
    <aside className={open ? 'chat-dock open' : 'chat-dock'} aria-label="Team chat">
      <div className="chat-dock-bar">
        <button
          type="button"
          className="chat-dock-toggle"
          aria-expanded={open}
          onClick={toggle}
        >
          <span aria-hidden="true">💬</span> Chat
          {!open && unread ? <span className="chat-dock-badge">{unread > 9 ? '9+' : unread}</span> : null}
        </button>
        {open ? (
          <>
            <button
              type="button"
              className="chat-dock-btn"
              onClick={onOpenFull}
              aria-label="Open the full chat"
              title="Open the full chat"
            >
              ⤢
            </button>
            <button
              type="button"
              className="chat-dock-btn"
              onClick={toggle}
              aria-label="Minimise chat"
              title="Minimise"
            >
              —
            </button>
          </>
        ) : null}
      </div>
      {open ? (
        <div className="chat-dock-body">
          <PortalChat
            db={db}
            getToken={getToken}
            run={run}
            me={me}
            onStartCall={onStartCall}
            voice={voice}
          />
        </div>
      ) : null}
    </aside>
  );
}
