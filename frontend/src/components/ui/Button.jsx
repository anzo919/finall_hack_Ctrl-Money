import { cn } from '../../lib/cn'

const variants = {
  primary: 'bg-sun-400 text-forest-900 hover:bg-sun-300 shadow-sun',
  secondary: 'bg-forest-700 text-white hover:bg-forest-600',
  outline: 'border border-forest-700/30 bg-white text-forest-800 hover:bg-leaf-50',
  soft: 'bg-leaf-100 text-forest-800 hover:bg-leaf-200',
  ghost: 'text-forest-800 hover:bg-forest-900/5',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
}

const sizes = {
  sm: 'h-9 px-4 text-sm gap-1.5',
  md: 'h-11 px-6 text-sm gap-2',
  lg: 'h-13 px-8 text-base gap-2.5',
  icon: 'size-10 p-0',
}

/**
 * Pill button used across the app.
 * Pass `as="a"` (or any component) to render a link with the same style.
 */
export function Button({
  as: Comp = 'button',
  variant = 'primary',
  size = 'md',
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  fullWidth = false,
  className,
  children,
  ...props
}) {
  return (
    <Comp
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...(Comp === 'button' && !props.type ? { type: 'button' } : {})}
      {...props}
    >
      {LeftIcon && <LeftIcon className="size-4" aria-hidden />}
      {children}
      {RightIcon && <RightIcon className="size-4" aria-hidden />}
    </Comp>
  )
}
