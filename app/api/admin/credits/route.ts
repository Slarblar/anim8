import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import { getCreditLogos, saveCreditLogos } from '@/lib/credit-logos';

export async function GET() {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ logos: await getCreditLogos() });
}

export async function PUT(req: NextRequest) {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let body: { logos?: unknown };
  try {
    body = (await req.json()) as { logos?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  try {
    const logos = await saveCreditLogos(body.logos);
    return NextResponse.json({ logos });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save credits.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
