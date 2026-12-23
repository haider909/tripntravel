import fs from 'node:fs';
import path from 'node:path';

/**
 * The "back soon" switch: a file named maintenance.on beside the database. Making the file closes the site at
 * once, deleting it opens the site again, without a restart. Used while the site moves to another server.
 */
export function inMaintenance(): boolean {
  const db = (process.env.DATABASE_URL || 'file:./data/tripntravel.db').replace(/^file:/, '');
  const folder = path.dirname(path.isAbsolute(db) ? db : path.resolve(/*turbopackIgnore: true*/ process.cwd(), db));
  return fs.existsSync(path.join(/*turbopackIgnore: true*/ folder, 'maintenance.on'));
}
