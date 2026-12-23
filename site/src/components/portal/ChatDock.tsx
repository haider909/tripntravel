'use client';

import React, { useEffect, useState } from 'react';
import { ChatIcon } from './ChatIcons';
import { PortalChat } from './PortalChat';

const OPEN_KEY = 'tt-dock-open';

/** Messenger-style chat that floats at the bottom-right of every staff screen except the Chat tab itself. */
export function ChatDock({ onOpenFull, ...chatProps }: React.ComponentProps<typeof PortalChat> & { onOpenFull: () => void }) {
  const [open, setOpen] = useState(false);
  const { unread } = chatProps.chat;

  useEffect(() => {
    // The open state lives in the browser tab, so it is restored after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read stored UI state after hydration
    setOpen(sessionStorage.getItem(OPEN_KEY) === '1');
  }, []);

  const toggle = () => {
    setOpen(!open);
    sessionStorage.setItem(OPEN_KEY, open ? '0' : '1');
  };

  return (
    <aside className={open ? 'chat-dock open' : 'chat-dock'} aria-label="Team chat">
      <div className="chat-dock-bar">
        <button type="button" className="chat-dock-toggle" aria-expanded={open} onClick={toggle}>
          <ChatIcon name="chat" /> Chat
          {unread ? <span className="chat-dock-badge">{unread > 99 ? '99+' : unread}<span className="sr-only"> unread</span></span> : null}
        </button>
        {open ? (
          <>
            <button type="button" className="chat-dock-btn" onClick={onOpenFull} aria-label="Open the full chat" title="Open the full chat">
              ⤢
            </button>
            <button type="button" className="chat-dock-btn" onClick={toggle} aria-label="Minimise chat" title="Minimise">
              —
            </button>
          </>
        ) : null}
      </div>
      {open ? (
        <div className="chat-dock-body">
          <PortalChat {...chatProps} />
        </div>
      ) : null}
    </aside>
  );
}
