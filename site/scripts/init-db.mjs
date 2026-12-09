// Initializes and seeds the local SQLite database configured in .env (DATABASE_URL).
// Run: npm run db:init
import fs from 'node:fs';
import path from 'node:path';

// Load .env.local then .env when running outside `next` (matching Next.js precedence)
for (const file of ['.env.local', '.env']) {
  const envPath = path.join(process.cwd(), file);
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
    }
  }
}

const { getLocalDb } = await import('../src/lib/local-db.ts');
const db = getLocalDb();
const products = db.prepare('SELECT COUNT(*) AS n FROM products').get();
const users = db.prepare('SELECT COUNT(*) AS n FROM users').get();
console.log(
  `Local SQLite DB ready (${process.env.DATABASE_URL || 'file:./data/tripntravel.db'}): ${products.n} products, ${users.n} users`,
);
