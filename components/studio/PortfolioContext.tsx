'use client'
import { createContext, useContext, type ReactNode } from 'react'
import { originalPortfolio, type PublicPortfolio } from '@/lib/published-portfolio'

const PortfolioContext = createContext(originalPortfolio)

export function PortfolioProvider({
  value,
  children,
}: {
  value: PublicPortfolio
  children: ReactNode
}) {
  return <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>
}

export function usePortfolio() {
  return useContext(PortfolioContext)
}
