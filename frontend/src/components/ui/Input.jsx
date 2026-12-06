import { useId } from 'react'
import { cn } from '../../lib/cn'

/**
 * Text field with an optional leading icon.
 * `label` is visually hidden unless `showLabel` is set, but always read by screen readers.
 */
export function Input({ label, showLabel = false, icon: Icon, error, hint, className, id, ...props }) {
  const autoId = useId()
  const inputId = id ?? autoId
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined

  return (
    <div className={cn('w-full', className)}>
      <label htmlFor={inputId} className={cn('mb-1.5 block text-sm font-medium text-ink-700', !showLabel && 'sr-only')}>
        {label}
      </label>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />}
        <input
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          placeholder={showLabel ? props.placeholder : (props.placeholder ?? label)}
          className={cn(
            'h-11 w-full rounded-xl border bg-white text-sm text-ink-900 placeholder:text-ink-400 transition',
            'focus:border-sun-400 focus:ring-4 focus:ring-sun-100 focus:outline-none',
            Icon ? 'ps-10 pe-3.5' : 'px-3.5',
            error ? 'border-red-300' : 'border-ink-200',
          )}
          {...props}
        />
      </div>
      {error && (
        <p id={`${inputId}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={`${inputId}-hint`} className="mt-1 text-xs text-ink-500">
          {hint}
        </p>
      )}
    </div>
  )
}
