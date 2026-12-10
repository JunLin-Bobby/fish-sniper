import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

// 合併樣式，讓功能元件可覆寫共用元件的 Tailwind 預設值。
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
