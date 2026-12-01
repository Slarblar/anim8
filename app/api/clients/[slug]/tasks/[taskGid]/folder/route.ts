import { NextRequest, NextResponse } from 'next/server';
import { clientOwnsPortalTask } from '@/lib/asana';
import { requireAdminSession } from '@/lib/auth-guards';
import { generateTaskFolder } from '@/lib/client-drive-folders';
import { getClientBySlug, getClientPortalRedirect } from '@/lib/client-registry';

export const maxDuration = 60;

async function resolveClient(req: NextRequest, slug: string) {
  const client = await getClientBySlug(slug);
  if (client) return { client } as const;

  const redirectSlug = await getClientPortalRedirect(slug);
  if (redirectSlug) {
    const url = new URL(req.url.replace(`/clients/${slug}/`, `/clients/${redirectSlug}/`));
    return { redirect: NextResponse.redirect(url, 308) } as const;
  }

  return { notFound: true } as const;
}

export async function POST(
  req: NextRequest,
  { params }: { params: { slug: string; taskGid: string } }
) {
  if (!(await requireAdminSession())) {
    return NextResponse.json({ error: 'Studio login required.' }, { status: 401 });
  }

  const resolved = await resolveClient(req, params.slug);
  if ('redirect' in resolved && resolved.redirect) return resolved.redirect;
  if ('notFound' in resolved) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const { client } = resolved;
  const owns = await clientOwnsPortalTask(params.taskGid, client.filters, {
    engagement: client.engagement,
    names: [client.displayName, client.slug],
  });
  if (!owns) {
    return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  }

  try {
    const folder = await generateTaskFolder(client, params.taskGid);
    return NextResponse.json({ ok: true, ...folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not generate the folder.';
    console.error('Drive folder generation failed', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
