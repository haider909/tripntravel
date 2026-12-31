import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { isStaffRequest } from '@/lib/staff.server';

// The public pages are saved copies. After staff change a review or a package, this makes them rebuild
// on the next visit. Only staff who work on packages or reviews can ask for it.
export async function POST(req: NextRequest) {
  if (!(await isStaffRequest(req, 'packages', 'reviews'))) return NextResponse.json({ ok: false }, { status: 403 });

  revalidatePath('/', 'layout');
  return NextResponse.json({ ok: true });
}
