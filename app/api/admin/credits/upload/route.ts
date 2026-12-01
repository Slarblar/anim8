import { put } from '@vercel/blob';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import { clientBlobToken } from '@/lib/blob-credentials';

export const maxDuration = 60;

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);

export async function POST(req: NextRequest) {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const token = clientBlobToken();
  if (!token) {
    return NextResponse.json({ error: 'Image uploads are temporarily unavailable.' }, { status: 503 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a logo image.' }, { status: 400 });
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json({ error: 'Use a PNG, JPG, WebP, or SVG logo.' }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'Logos need to be 2 MB or smaller.' }, { status: 400 });
  }

  const safeName = file.name.replace(/[^\w.\-]+/g, '_').slice(0, 80) || 'logo';
  try {
    const blob = await put(`credits/${Date.now()}-${safeName}`, file, {
      access: 'public',
      addRandomSuffix: true,
      contentType: file.type,
      token,
    });
    return NextResponse.json({ url: blob.url });
  } catch (error) {
    console.error('Credit logo upload failed', error);
    return NextResponse.json({ error: 'Could not upload that logo.' }, { status: 500 });
  }
}
