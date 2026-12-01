import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import { readWorkBank, saveSelectedWork, WorkBankConflict } from '@/lib/work-bank-store';

export async function GET() {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { selected } = await readWorkBank();
    return NextResponse.json({ ids: selected });
  } catch {
    return NextResponse.json({ error: 'Could not load Selected work.' }, { status: 503 });
  }
}

export async function PUT(req: NextRequest) {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let body: { ids?: unknown };
  try {
    body = (await req.json()) as { ids?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  try {
    const ids = await saveSelectedWork(body.ids);
    return NextResponse.json({ ids });
  } catch (error) {
    if (error instanceof WorkBankConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error('Selected work save failed', error);
    return NextResponse.json({ error: 'Could not save Selected work.' }, { status: 500 });
  }
}
