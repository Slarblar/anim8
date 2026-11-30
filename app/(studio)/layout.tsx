import { Shell } from '@/components/studio/Shared'
import './studio.css'
import { getPublicPortfolio } from '@/lib/portfolio-server'
import { PortfolioProvider } from '@/components/studio/PortfolioContext'
export default async function StudioLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <PortfolioProvider value={await getPublicPortfolio()}><Shell>{children}</Shell></PortfolioProvider>
}
