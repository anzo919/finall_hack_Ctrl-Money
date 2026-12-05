import { Check, Circle } from 'lucide-react'
import { cn } from '../../lib/cn'

/** Single row with a round check mark; used in checklists and "points forts". */
export function CheckItem({ done = true, children, className, tone = 'forest' }) {
  return (
    <li className={cn('flex items-start gap-2.5 text-sm', done ? 'text-ink-700' : 'text-ink-500', className)}>
      {done ? (
        <span
          className={cn(
            'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full',
            tone === 'sun' ? 'bg-sun-400 text-forest-900' : 'bg-forest-600 text-white',
          )}
        >
          <Check className="size-3" strokeWidth={3.5} aria-hidden />
        </span>
      ) : (
        <Circle className="mt-0.5 size-5 shrink-0 text-ink-300" aria-hidden />
      )}
      <span className="min-w-0">{children}</span>
    </li>
  )
}
