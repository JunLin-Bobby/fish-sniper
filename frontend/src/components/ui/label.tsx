import { Root } from '@radix-ui/react-label'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils.ts'

// 以 htmlFor 關聯表單控制項，點標籤也可操作對應欄位。
export function Label({ className, ...props }: ComponentProps<typeof Root>) {
  return <Root data-slot="label" className={cn('text-sm', className)} {...props} />
}
