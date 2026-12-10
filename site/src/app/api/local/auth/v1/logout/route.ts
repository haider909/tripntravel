import { NextRequest, NextResponse } from 'next/server';
import { endSession } from '@/lib/local-auth';

export async function POST(req: NextRequest) {
  const match = (req.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (match) endSession(match[1]);
  return NextResponse.json({});
}
