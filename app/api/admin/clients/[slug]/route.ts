import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import {
  deactivateClientLink,
  deleteClientLink,
  DriveFilingError,
  reactivateClientLink,
  renameClientLink,
  updateClientDriveFiling,
  updateClientDriveFolder,
  updateFrameReviewLinks,
  updateClientEngagement,
  updateShareFinalLinks,
} from '@/lib/client-registry';

type PatchBody = {
  action?:
    | 'deactivate'
    | 'reactivate'
    | 'rename'
    | 'setDriveFolder'
    | 'setDriveFiling'
    | 'setEngagement'
    | 'setFrameReviewLinks'
    | 'setShareFinalLinks';
  links?: unknown;
  previous?: unknown;
  shareFinalLinks?: boolean;
  newSlug?: string;
  driveFolderUrl?: string;
  driveFiling?: unknown;
  engagement?: string;
};

export async function PATCH(req: NextRequest, { params }: { params: { slug: string } }) {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: PatchBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  try {
    if (body.action === 'deactivate') {
      await deactivateClientLink(params.slug);
    } else if (body.action === 'reactivate') {
      await reactivateClientLink(params.slug);
    } else if (body.action === 'rename') {
      const newSlug = body.newSlug?.trim();
      if (!newSlug) {
        return NextResponse.json({ error: 'New slug is required.' }, { status: 400 });
      }
      await renameClientLink(params.slug, newSlug);
    } else if (body.action === 'setFrameReviewLinks') {
      await updateFrameReviewLinks(params.slug, body.links, body.previous);
    } else if (body.action === 'setShareFinalLinks') {
      if (typeof body.shareFinalLinks !== 'boolean') {
        return NextResponse.json({ error: 'Choose whether to share final links.' }, { status: 400 });
      }
      await updateShareFinalLinks(params.slug, body.shareFinalLinks);
    } else if (body.action === 'setDriveFolder') {
      await updateClientDriveFolder(params.slug, body.driveFolderUrl ?? '');
    } else if (body.action === 'setDriveFiling') {
      await updateClientDriveFiling(params.slug, body.driveFiling ?? null);
    } else if (body.action === 'setEngagement') {
      if (!body.engagement?.trim()) {
        return NextResponse.json({ error: 'Choose a client type.' }, { status: 400 });
      }
      await updateClientEngagement(params.slug, body.engagement);
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DriveFilingError) {
      return NextResponse.json({ error: 'Fix these before saving.', problems: err.problems }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Action failed.' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { slug: string } }) {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    await deleteClientLink(params.slug);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Delete failed.' },
      { status: 400 }
    );
  }
}
