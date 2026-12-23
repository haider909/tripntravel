'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatOverview } from './chat-shared';
import type { DbFn } from './types';

const POLL_MS = 10000;
const EMPTY: ChatOverview = { people: [], rooms: [], reads: [] };

export interface ChatOverviewApi extends ChatOverview {
  ready: boolean;
  unread: number;
  refresh: () => Promise<void>;
}

/** Who works here, what is unread and who has read what. Shared by the Chat tab, the floating chat and the tab badge. */
export function useChatOverview(db: DbFn, me: string | null): ChatOverviewApi {
  const [data, setData] = useState<(ChatOverview & { me: string }) | null>(null);
  const newestRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (!me) return;
    const next = await db<ChatOverview>('rpc/chat_overview', { method: 'POST', body: {} });
    // Someone who no longer works here keeps their place in the list while there are messages with them.
    for (const r of next.rooms) {
      const email = r.room.startsWith('dm:') ? r.room.slice(3).split('|').find((e) => e !== me) : undefined;
      if (email && !next.people.some((p) => p.email === email)) {
        next.people.push({ email, name: null, position: 'No longer on the staff', last_seen: null, online: false, gone: true });
      }
    }
    setData({ ...next, me });
    const waiting = next.rooms.filter((r) => r.unread > 0);
    const newest = waiting.map((r) => r.last_at).sort().pop() || '';
    const known = newestRef.current;
    newestRef.current = known && known > newest ? known : newest;
    // Only a message that came in while this window was in the background is worth an alert.
    if (known !== null && newest > known && document.hidden && window.Notification?.permission === 'granted') {
      const room = waiting.find((r) => r.last_at === newest);
      const who = next.people.find((p) => p.email === room?.sender)?.name || room?.sender.split('@')[0] || 'Team chat';
      new Notification(who, { body: room?.text || 'New message', tag: 'tt-chat' });
    }
  }, [db, me]);

  useEffect(() => {
    if (!me) return;
    newestRef.current = null;
    const tick = () => {
      refresh().catch(() => {});
    };
    tick();
    const id = setInterval(tick, POLL_MS);
    return () => clearInterval(id);
  }, [me, refresh]);

  const mine = data && data.me === me ? data : null;
  return {
    ...(mine ?? EMPTY),
    ready: Boolean(mine),
    unread: mine ? mine.rooms.reduce((n, r) => n + r.unread, 0) : 0,
    refresh,
  };
}
