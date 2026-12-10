import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils.ts'

// 將欄位標籤、控制項和對應錯誤排列成同一組。
export function Field({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="field" className={cn('grid min-w-0 content-start gap-2', className)} {...props} />
}
