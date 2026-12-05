import { cn } from '../../lib/cn'

export function ProgressBar({ value, max = 100, tone = 'sun', label, className }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
      className={cn('h-2.5 w-full overflow-hidden rounded-full', tone === 'sun' ? 'bg-sun-100' : 'bg-leaf-100', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-700 ease-out', tone === 'sun' ? 'bg-sun-400' : 'bg-forest-600')}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}
