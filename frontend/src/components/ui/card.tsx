import { Slot } from '@radix-ui/react-slot'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils.ts'

// 面板保留呼叫端的 HTML 語意，例如區段、側欄或可操作的魚獲卡。
export function Card({ className, asChild, ...props }: ComponentProps<'div'> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'div'
  return <Component data-slot="card" className={cn(
    'rounded-2xl border border-border bg-card text-card-foreground backdrop-blur-[18px]', className,
  )} {...props} />
}
