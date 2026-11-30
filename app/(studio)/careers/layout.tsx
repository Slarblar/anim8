import type { Metadata } from 'next'
import { pageMeta } from '@/components/studio/Shared'

export const metadata: Metadata = pageMeta(
  'Careers — Anim-8',
  'Join the Anim-8 team for 2027. Open roles in design, 3D, animation, and editorial. Based in Ho Chi Minh City, working with U.S. clients on global projects.',
  '/careers'
)

export default function CareersLayout({ children }: { children: React.ReactNode }) {
  return children
}
