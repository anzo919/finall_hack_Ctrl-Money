import { Check, X } from 'lucide-react'
import { cn } from '../../lib/cn'

/**
 * Vertical step list.
 * steps = [{ title, subtitle, status: 'done' | 'current' | 'attention' | 'failed' | 'pending' }]
 * attention = waiting on the person (e.g. documents requested); failed = the flow stopped here.
 */
export function Timeline({ steps, className }) {
  return (
    <ol className={cn('relative', className)}>
      {steps.map((s, i) => {
        const last = i === steps.length - 1
        return (
          <li key={s.title} className="relative flex gap-4 pb-6 last:pb-0" aria-current={['current', 'attention'].includes(s.status) ? 'step' : undefined}>
            {!last && (
              <span
                aria-hidden
                className={cn(
                  'absolute top-7 start-[13px] h-[calc(100%-1.75rem)] w-0.5',
                  s.status === 'done' ? 'bg-forest-600' : 'bg-ink-200',
                )}
              />
            )}
            <span
              className={cn(
                'relative z-10 grid size-7 shrink-0 place-items-center rounded-full',
                s.status === 'done' && 'bg-forest-600 text-white',
                s.status === 'current' && 'bg-sun-400 ring-4 ring-sun-100',
                s.status === 'pending' && 'border-2 border-ink-200 bg-white',
                s.status === 'attention' && 'bg-sun-500 text-white ring-4 ring-sun-100',
                s.status === 'failed' && 'bg-red-600 text-white',
              )}
            >
              {s.status === 'done' && <Check className="size-4" strokeWidth={3} aria-hidden />}
              {s.status === 'current' && <span className="size-2.5 rounded-full bg-white" />}
              {s.status === 'pending' && <span className="size-2 rounded-full bg-ink-200" />}
              {s.status === 'attention' && <span className="text-sm font-extrabold leading-none">!</span>}
              {s.status === 'failed' && <X className="size-4" strokeWidth={3} aria-hidden />}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn('text-sm font-semibold', s.status === 'pending' ? 'text-ink-400' : 'text-ink-900')}>{s.title}</p>
              {s.subtitle && (
                <p className={cn('mt-0.5 text-sm', s.status === 'current' ? 'text-forest-700' : s.status === 'attention' ? 'font-semibold text-sun-700' : s.status === 'failed' ? 'text-red-700' : 'text-ink-500')}>{s.subtitle}</p>
              )}
            </div>
            <span className="sr-only">{{ done: 'terminé', current: 'en cours', attention: 'action requise', failed: 'arrêté' }[s.status] ?? 'à venir'}</span>
          </li>
        )
      })}
    </ol>
  )
}
