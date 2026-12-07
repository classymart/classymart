import { NextResponse } from 'next/server';

// Retired: nothing calls this endpoint any more (collection pages filter on the
// server). Safe to delete this file.
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ error: 'Gone' }, { status: 410 });
}
