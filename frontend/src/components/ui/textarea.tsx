import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils.ts'

// 保留原生多行文字編輯與垂直調整能力。
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(
    'min-h-11 w-full min-w-0 resize-y rounded-lg border border-border bg-(--fs-sub) px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-ring disabled:opacity-50 aria-invalid:border-(--fs-danger-border)',
    className,
  )} {...props} />
}
