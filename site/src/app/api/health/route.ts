import fs from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { getLocalDb, resolveUploadDir } from '@/lib/local-db';
import { mailReady } from '@/lib/mail.server';
import { inMaintenance } from '@/lib/maintenance.server';
import { IS_LOCAL_MODE } from '@/lib/site';

export const dynamic = 'force-dynamic';

/** Is everything the site needs in place? Says only yes or no for each part, never why: anyone can open it. */
export async function GET() {
  if (!IS_LOCAL_MODE) return NextResponse.json({ ok: true });
  let database = false;
  try {
    database = Boolean(getLocalDb().prepare('SELECT 1 AS ok FROM products LIMIT 1').get());
  } catch (e) {
    console.error('health: database', (e as Error).message);
  }
  const uploads = await fs.access(resolveUploadDir(), fs.constants.R_OK | fs.constants.W_OK).then(() => true, () => false);
  const ok = database && uploads;
  return NextResponse.json(
    { ok, database, uploads, email: mailReady(), open: !inMaintenance() },
    { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
}
