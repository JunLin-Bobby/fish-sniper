import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils.ts'

const buttonVariants = cva(
  [
    'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[10px] px-4 py-2',
    'text-[13px] font-semibold wrap-anywhere no-underline [&_svg]:shrink-0',
    'motion-safe:transition-colors motion-safe:duration-150 disabled:opacity-40 active:enabled:opacity-85',
  ],
  {
    variants: {
      variant: {
        default: 'border border-primary bg-primary text-primary-foreground font-bold hover:border-(--fs-green-hover) hover:bg-(--fs-green-hover)',
        outline: 'border border-border bg-(--fs-sub) text-foreground hover:border-(--fs-green-line) hover:bg-(--fs-sub-hover)',
        secondary: 'border border-(--fs-green-line) bg-secondary text-secondary-foreground hover:bg-(--fs-green-tint-hover)',
        ghost: 'border border-transparent hover:bg-(--fs-sub)',
        destructive: 'border border-(--fs-danger-border) bg-(--fs-danger-bg) text-(--fs-danger) hover:border-(--fs-danger)',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

// 共用按鈕保留原生表單行為，也能將樣式套到既有連結。
export function Button({ className, variant, asChild, type = 'button', ...props }:
  ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return <Component data-slot="button" className={cn(buttonVariants({ variant }), className)}
    type={asChild ? undefined : type} {...props} />
}
