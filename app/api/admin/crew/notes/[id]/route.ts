import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import { parseCrewNotePatch } from '@/lib/crew-notes';
import { CrewNotesConflict, deleteCrewNote, updateCrewNote } from '@/lib/crew-notes-store';
import { getCrewMember } from '@/lib/crew-directory';

type RouteContext = { params: { id: string } };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const id = params.id?.trim();
  if (!id) return NextResponse.json({ error: 'Missing note.' }, { status: 400 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = parseCrewNotePatch(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  if (parsed.value.crewEmail) {
    const member = await getCrewMember(parsed.value.crewEmail);
    if (!member) {
      return NextResponse.json({ error: 'That person is not in the crew directory.' }, { status: 400 });
    }
  }

  try {
    const note = await updateCrewNote(id, parsed.value);
    if (!note) return NextResponse.json({ error: 'That note is no longer here.' }, { status: 404 });
    return NextResponse.json({ note });
  } catch (err) {
    if (err instanceof CrewNotesConflict) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : 'Could not save the note.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const id = params.id?.trim();
  if (!id) return NextResponse.json({ error: 'Missing note.' }, { status: 400 });

  try {
    const removed = await deleteCrewNote(id);
    if (!removed) return NextResponse.json({ error: 'That note is no longer here.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof CrewNotesConflict) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : 'Could not delete the note.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
