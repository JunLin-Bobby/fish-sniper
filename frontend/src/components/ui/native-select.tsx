import { ChevronDown } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils.ts'

// 保留瀏覽器原生選項、鍵盤操作及行動端選單。
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return <div data-slot="native-select-wrapper" className="relative min-w-0">
    <select data-slot="native-select" className={cn(
      'min-h-11 w-full min-w-0 appearance-none rounded-lg border border-border bg-(--fs-sub) px-3 py-2 pe-9 text-base text-foreground focus-visible:border-ring disabled:opacity-50 aria-invalid:border-(--fs-danger-border)',
      className,
    )} {...props} />
    <ChevronDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
  </div>
}
