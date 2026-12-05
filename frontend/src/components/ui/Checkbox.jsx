import { useId } from 'react'
import { Check } from 'lucide-react'
import { cn } from '../../lib/cn'

export function Checkbox({ label, className, id, ...props }) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <label htmlFor={inputId} className={cn('flex cursor-pointer items-start gap-2.5 text-sm text-ink-700', className)}>
      <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
        <input
          id={inputId}
          type="checkbox"
          className="peer size-5 cursor-pointer appearance-none rounded-md border border-ink-300 bg-white transition checked:border-sun-500 checked:bg-sun-400"
          {...props}
        />
        <Check
          className="pointer-events-none absolute size-3.5 text-forest-900 opacity-0 peer-checked:opacity-100"
          strokeWidth={3}
          aria-hidden
        />
      </span>
      <span>{label}</span>
    </label>
  )
}
