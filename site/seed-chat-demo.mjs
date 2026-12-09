// Adds two demo colleagues (sara online, bilal offline) and a few chat messages to the LOCAL SQLite database,
// so the staff chat can be tried without a second person. Local mode only: it never touches Supabase.
//   DATABASE_URL=file:./data/tripntravel.db node seed-chat-demo.mjs
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
const db = new DatabaseSync((process.env.DATABASE_URL || 'file:./data/tripntravel.db').replace(/^file:/, ''));
const me = 'staff@tripntravel.pk';
const sara = 'sara@tripntravel.pk', bilal = 'bilal@tripntravel.pk';
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
db.prepare('INSERT OR REPLACE INTO staff_presence (email,last_seen) VALUES (?,?)').run(sara, iso(now));
db.prepare('INSERT OR REPLACE INTO staff_presence (email,last_seen) VALUES (?,?)').run(bilal, iso(now - 3600000));
const room = (a, b) => `dm:${[a, b].sort().join('|')}`;
const add = (r, sender, body, ago, kind = 'text') =>
  db.prepare('INSERT INTO staff_messages (id,room,sender,body,kind,created_at) VALUES (?,?,?,?,?,?)').run(randomUUID(), r, sender, body, kind, iso(now - ago));
const r1 = room(me, sara);
add(r1, sara, 'Salam! Did the Dubai quote go out?', 26 * 3600000);
add(r1, me, 'Walaikum salam, yes sent this morning.', 26 * 3600000 - 60000);
add(r1, sara, 'Great, customer asked about baggage too.', 120000);
add(r1, sara, 'Can you check the Emirates allowance?', 100000);
add(r1, me, 'On it.', 60000);
add(r1, sara, JSON.stringify({ t: 'offer', id: 'x', video: false }), 30000, 'call');
add('team', bilal, 'Reminder: Umrah group list due today.', 7200000);
add('team', sara, 'Done on my side.', 3600000);
add('team', me, 'Thanks both.', 3000000);
console.log('seeded');
