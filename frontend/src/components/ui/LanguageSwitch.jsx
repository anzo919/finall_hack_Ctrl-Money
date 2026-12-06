import { Languages } from 'lucide-react'
import { cn } from '../../lib/cn'

/**
 * Two-option language switch (Français / تونسي). `options` are { id, label, short }.
 * The labels are never translated: each language is written in its own script.
 */
export function LanguageSwitch({ value, options, onChange, compact = false, className }) {
  return (
    <div role="group" aria-label="Langue" translate="no"
      className={cn('inline-flex items-center gap-0.5 rounded-full border border-ink-200 bg-white/80 p-0.5 text-xs font-semibold', className)}>
      {!compact && <Languages className="mx-1.5 size-3.5 text-ink-500" aria-hidden />}
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)} aria-pressed={value === o.id} lang={o.id === 'tn' ? 'ar-TN' : 'fr'}
          className={cn('cursor-pointer rounded-full px-2.5 py-1 transition', value === o.id ? 'bg-forest-700 text-white' : 'text-ink-700 hover:bg-cream-100')}>
          {compact ? o.short : o.label}
        </button>
      ))}
    </div>
  )
}
