import { AlertTriangle, CheckCircle2, Info, Loader2 } from 'lucide-react'
import { cn } from '../../lib/cn'

export function Spinner({ className, label = 'Chargement…' }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-sm text-ink-500', className)}>
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </span>
  )
}

/** Full-area loading state for a page section. */
export function Loading({ label }) {
  return (
    <div className="grid min-h-40 place-items-center">
      <Spinner label={label} />
    </div>
  )
}

const tones = {
  error: ['border-red-200 bg-red-50 text-red-800', AlertTriangle],
  success: ['border-leaf-200 bg-leaf-50 text-forest-800', CheckCircle2],
  info: ['border-sun-200 bg-sun-50 text-ink-900', Info],
}

export function Alert({ tone = 'info', title, children, action, className }) {
  const [cls, Icon] = tones[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-2xl border p-4 text-sm', cls, className)}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
      {action}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-ink-200 bg-cream-50 px-6 py-10 text-center">
      {Icon && <Icon className="size-10 text-forest-600" strokeWidth={1.6} aria-hidden />}
      <p className="mt-3 font-bold text-ink-900">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-ink-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
