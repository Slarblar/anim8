import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import { addWorkTag } from '@/lib/work-bank-store';

export async function POST(req: NextRequest) {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const label = body && typeof body === 'object' && typeof (body as { label?: unknown }).label === 'string'
    ? (body as { label: string }).label
    : '';
  const tag = await addWorkTag(label);
  if ('error' in tag) return NextResponse.json({ error: tag.error }, { status: 400 });
  return NextResponse.json({ tag });
}
