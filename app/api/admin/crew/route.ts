import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth-guards';
import {
  addOrUpdateCrewMember,
  listCrewMembers,
  type CrewLocation,
  type EmploymentType,
} from '@/lib/crew-directory';
import { ensureAllCrewPtoAccrualCaughtUp } from '@/lib/pto-accrual';

const EMPLOYMENT_TYPES: EmploymentType[] = ['full_time', 'part_time', 'contractor'];

export async function GET() {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Catch up any months the monthly cron hasn't granted yet so the directory
  // always shows handbook-accurate balances (not stuck at 0 after a start date).
  await ensureAllCrewPtoAccrualCaughtUp();

  const members = await listCrewMembers();
  return NextResponse.json({ members });
}

type CreateCrewBody = {
  email?: string;
  name?: string;
  role?: string;
  level?: string;
  startDate?: string;
  initialPtoBalanceDays?: number;
  location?: CrewLocation;
  employmentType?: EmploymentType;
  weeklyContractedHours?: number;
  onProbation?: boolean;
};

export async function POST(req: NextRequest) {
  const admin = await requireAdminSession();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: CreateCrewBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!body.email?.trim() || !body.name?.trim()) {
    return NextResponse.json({ error: 'Name and email are required.' }, { status: 400 });
  }

  try {
    const member = await addOrUpdateCrewMember({
      email: body.email,
      name: body.name,
      role: body.role ?? '',
      level: body.level ?? '',
      startDate: body.startDate || null,
      initialPtoBalanceDays:
        typeof body.initialPtoBalanceDays === 'number' ? body.initialPtoBalanceDays : undefined,
      location: body.location === 'US' || body.location === 'VN' ? body.location : undefined,
      employmentType: body.employmentType && EMPLOYMENT_TYPES.includes(body.employmentType) ? body.employmentType : undefined,
      weeklyContractedHours:
        typeof body.weeklyContractedHours === 'number' && body.weeklyContractedHours > 0
          ? body.weeklyContractedHours
          : undefined,
      onProbation: body.onProbation === true ? true : undefined,
    });

    if (member.onProbation) {
      if (member.startDate) {
        const { recomputePtoBalanceForMember } = await import('@/lib/pto-accrual');
        const result = await recomputePtoBalanceForMember(member.email);
        return NextResponse.json({ member: result.member });
      }
      return NextResponse.json({ member });
    }

    // If they set a hire date (and didn't manually seed a balance), catch accrual up now.
    if (body.startDate && typeof body.initialPtoBalanceDays !== 'number') {
      const { recomputePtoBalanceForMember } = await import('@/lib/pto-accrual');
      const result = await recomputePtoBalanceForMember(member.email);
      return NextResponse.json({ member: result.member });
    }

    return NextResponse.json({ member });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to add crew member.' },
      { status: 400 }
    );
  }
}
