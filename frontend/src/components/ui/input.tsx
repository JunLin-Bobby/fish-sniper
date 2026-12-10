import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils.ts'

// 保留搜尋、數值、日期等原生輸入類型及可及屬性。
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input data-slot="input" className={cn(
    'min-h-11 w-full min-w-0 rounded-lg border border-border bg-(--fs-sub) px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-ring disabled:opacity-50 aria-invalid:border-(--fs-danger-border)',
    className,
  )} {...props} />
}
