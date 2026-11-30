'use client'
import { GlobeWork } from '../ui/GlobeWork'
import { usePortfolio } from './PortfolioContext'

export function PublishedGlobe() {
  return <GlobeWork items={usePortfolio().globe} />
}
