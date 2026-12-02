import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import { parseWorkInput } from '@/lib/work-bank';
import { createWorkPiece, readWorkBank, WorkBankConflict } from '@/lib/work-bank-store';

export async function GET() {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { pieces, hidden, tags, copies } = await readWorkBank();
    pieces.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    return NextResponse.json({ pieces, hidden, tags, copies }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not load the work bank.' }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = parseWorkInput(body);
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const piece = await createWorkPiece(parsed);
    return NextResponse.json({ piece });
  } catch (err) {
    if (err instanceof WorkBankConflict) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error('Work bank create failed', err);
    return NextResponse.json({ error: 'Could not save that piece.' }, { status: 500 });
  }
}
