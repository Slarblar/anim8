import { NextRequest, NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth-guards'
import { GLOBE_PORTFOLIO_ITEMS } from '@/lib/globe-portfolio-items'
import { setOriginalGlobeVisible } from '@/lib/work-bank-store'

export async function PATCH(request: NextRequest) {
  if (!await requireAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (typeof body?.visible !== 'boolean' || !GLOBE_PORTFOLIO_ITEMS.some(p => p.id === body.id)) {
    return NextResponse.json({ error: 'Choose an existing globe piece.' }, { status: 400 })
  }
  await setOriginalGlobeVisible(body.id, body.visible)
  return NextResponse.json({ ok: true })
}
