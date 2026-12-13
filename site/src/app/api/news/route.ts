import { NextResponse } from 'next/server';
import { fetchTravelNews } from '@/lib/news.server';

export const revalidate = 3600;

export async function GET() {
  return NextResponse.json({ items: await fetchTravelNews() });
}
