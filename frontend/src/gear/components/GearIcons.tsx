import type { GearCategory } from '../api/gearTypes.ts'

// 提供釣竿、捲線器與路亞三類單品的專屬極簡線條圖示。
export function GearCategoryIcon({ category }: { category: GearCategory }) {
  if (category === 'rod') {
    return (
      <svg className="gear-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 20 19.5 4.5" />
        <path d="M4 20 8.5 15.5" strokeWidth="3.2" />
        <circle cx="15.5" cy="8.5" r="1.3" />
        <path d="M19.5 4.5v6.5c0 2.2-1.8 3.2-3 2" strokeDasharray="2 2" strokeWidth="1.5" />
      </svg>
    )
  }
  if (category === 'reel') {
    return (
      <svg className="gear-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="10.5" cy="12" r="5.5" />
        <circle cx="10.5" cy="12" r="2" />
        <path d="M16 12h4.5M18.5 9.5v5" />
        <path d="M7.5 6.5h6" />
      </svg>
    )
  }
  return (
    <svg className="gear-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 13c3.5-4.5 9.5-5.5 14-2.5-3.2 4.4-9 5.8-14 2.5Z" />
      <circle cx="13.5" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
      <path d="M18 10.5l2.5-1.5v4L18 11.5" />
      <path d="M9.5 14.5v3a1.5 1.5 0 0 1-3 0" />
    </svg>
  )
}
