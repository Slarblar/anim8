import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import { projects } from '@/lib/studio-content';
import { saveCaseCopy } from '@/lib/work-bank-store';

export async function PUT(req: NextRequest) {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let body: { slug?: unknown; title?: unknown; introduction?: unknown; role?: unknown; sections?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!projects.some((project) => project.slug === slug)) {
    return NextResponse.json({ error: 'That case study is edited from its own piece.' }, { status: 400 });
  }
  try {
    const copy = await saveCaseCopy(slug, body);
    return NextResponse.json({ copy });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save that case study.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
