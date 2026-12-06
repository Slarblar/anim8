import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import { parseCrewNoteDraft, type CrewNoteSubject } from '@/lib/crew-notes';
import { CrewNotesConflict, createCrewNote, listCrewNotes } from '@/lib/crew-notes-store';
import { getCrewMember, listCrewMembers } from '@/lib/crew-directory';

function toSubject(member: {
  email: string;
  name: string;
  role: string;
  level: string;
  active: boolean;
}): CrewNoteSubject {
  return {
    email: member.email,
    name: member.name,
    role: member.role ?? '',
    level: member.level ?? '',
    active: member.active,
  };
}

export async function GET() {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [notes, members] = await Promise.all([listCrewNotes(), listCrewMembers()]);
  return NextResponse.json({ notes, members: members.map(toSubject) });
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

  const parsed = parseCrewNoteDraft(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const member = await getCrewMember(parsed.value.crewEmail);
  if (!member) {
    return NextResponse.json({ error: 'That person is not in the crew directory.' }, { status: 400 });
  }

  try {
    const note = await createCrewNote(parsed.value, { email: admin.email, name: admin.name });
    return NextResponse.json({ note });
  } catch (err) {
    if (err instanceof CrewNotesConflict) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : 'Could not publish the note.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
