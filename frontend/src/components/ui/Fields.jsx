import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'

const control =
  'w-full rounded-xl border bg-white text-sm text-ink-900 placeholder:text-ink-400 transition focus:border-sun-400 focus:ring-4 focus:ring-sun-100 focus:outline-none'

function Field({ id, label, error, hint, children, className }) {
  return (
    <div className={cn('w-full', className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-700">{label}</label>
      {children}
      {error && <p id={`${id}-error`} className="mt-1 text-xs text-red-600">{error}</p>}
      {!error && hint && <p id={`${id}-hint`} className="mt-1 text-xs text-ink-500">{hint}</p>}
    </div>
  )
}

export function Select({ label, options, error, hint, className, placeholder, ...props }) {
  const id = useId()
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <div className="relative">
        <select id={id} aria-invalid={!!error} className={cn(control, 'h-11 appearance-none pr-10 pl-3.5', error ? 'border-red-300' : 'border-ink-200')} {...props}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => {
            const value = typeof o === 'string' ? o : o.value
            return <option key={value} value={value}>{typeof o === 'string' ? o : o.label}</option>
          })}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
      </div>
    </Field>
  )
}

export function Textarea({ label, error, hint, className, rows = 3, ...props }) {
  const id = useId()
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <textarea id={id} rows={rows} aria-invalid={!!error} className={cn(control, 'px-3.5 py-2.5', error ? 'border-red-300' : 'border-ink-200')} {...props} />
    </Field>
  )
}
