import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils.ts'

// 使用原生表格語意，捲動區由頁面安排以支援固定指標欄。
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <table data-slot="table" className={cn('w-full text-sm', className)} {...props} />
}
