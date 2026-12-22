import { useEffect, useState } from 'react'

export const mainDashboardSections = ['home', 'map', 'logs', 'gear', 'ai'] as const
export const dashboardSections = [...mainDashboardSections, 'settings'] as const
export type DashboardSection = typeof dashboardSections[number]

// 舊網址轉成工作區，未知 hash 使用首頁。
export function sectionFromHash(hash = window.location.hash): DashboardSection {
  const value = hash.replace(/^#/, '')
  const aliases: Record<string, DashboardSection> = { overview: 'home', spots: 'map', strategy: 'ai' }
  return aliases[value] ?? dashboardSections.find(section => section === value) ?? 'home'
}

// 使用 hash 歷史切頁，不再根據捲動改變目的地。
export function useDashboardNavigation() {
  const [activeSection, setActiveSection] = useState<DashboardSection>(sectionFromHash)
  useEffect(() => {
    // 轉換舊連結且讓鍵盤使用者進入新的內容。
    function navigate() {
      const section = sectionFromHash()
      if (window.location.hash !== `#${section}`) history.replaceState(null, '', `#${section}`)
      setActiveSection(section)
      window.scrollTo(0, 0)
      document.getElementById('workspace-main')?.focus({ preventScroll: true })
    }
    navigate()
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  return { activeSection }
}
