import { cn } from '../../lib/cn'

const variants = {
  success: 'bg-leaf-100 text-forest-700',
  successSolid: 'bg-forest-600 text-white',
  sun: 'bg-sun-100 text-sun-700',
  neutral: 'bg-cream-200 text-ink-700',
  danger: 'bg-red-50 text-red-700',
  outline: 'border border-forest-700/20 text-forest-700',
}

const sizes = {
  sm: 'px-2.5 py-0.5 text-xs gap-1',
  md: 'px-3 py-1 text-sm gap-1.5',
}

export function Badge({ variant = 'success', size = 'sm', icon: Icon, className, children }) {
  return (
    <span
      className={cn('inline-flex items-center rounded-full font-semibold whitespace-nowrap', variants[variant], sizes[size], className)}
    >
      {Icon && <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} aria-hidden />}
      {children}
    </span>
  )
}
