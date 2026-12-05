import { cn } from '../../lib/cn'

const tones = {
  white: 'bg-white/90 border-cream-200',
  cream: 'bg-cream-50 border-cream-200',
  leaf: 'bg-leaf-50 border-leaf-200',
  sun: 'bg-sun-50 border-sun-100',
  forest: 'bg-forest-800 border-forest-700 text-white',
}

/** Rounded surface that holds every screen block. */
export function Card({ as: Comp = 'section', tone = 'white', padded = true, className, children, ...props }) {
  return (
    <Comp
      className={cn(
        'relative overflow-hidden rounded-[var(--radius-card)] border shadow-card',
        tones[tone],
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...props}
    >
      {children}
    </Comp>
  )
}

/**
 * Title row for a card: optional icon, title, subtitle,
 * and an `aside` slot (illustration, badge or action) on the right.
 */
export function CardHeader({ icon: Icon, title, subtitle, aside, className, titleAs: Title = 'h2' }) {
  return (
    <header className={cn('mb-5 flex items-start justify-between gap-4', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-leaf-100 text-forest-700">
            <Icon className="size-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <Title className="text-lg font-bold tracking-tight text-ink-900 sm:text-xl">{title}</Title>
          {subtitle && <p className="mt-1 text-sm leading-relaxed text-ink-500">{subtitle}</p>}
        </div>
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </header>
  )
}
