import { ArrowLeft } from 'lucide-react'
import { cn } from '../../lib/cn'

/** Yellow gradient page header with back link, title, subtitle and an illustration slot. */
export function PageBanner({ title, subtitle, onBack, backLabel = 'Retour', illustration, className }) {
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-r from-cream-50 via-sun-50 to-sun-200 p-5 shadow-card sm:p-7',
        className,
      )}
    >
      <div className="relative z-10 max-w-xl">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mb-3 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-700 hover:text-forest-700"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {backLabel}
          </button>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-ink-700 sm:text-base">{subtitle}</p>}
      </div>
      {illustration && (
        <div className="pointer-events-none absolute -right-6 bottom-0 hidden h-full w-[45%] max-w-sm items-end justify-end opacity-95 sm:flex">
          {illustration}
        </div>
      )}
    </section>
  )
}
