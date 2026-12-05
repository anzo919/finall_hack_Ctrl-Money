import { useId, useState } from 'react'
import { cn } from '../../lib/cn'

/**
 * Accessible tabs. `tabs` = [{ id, label, content }].
 * Works controlled (`value` + `onChange`) or uncontrolled (`defaultValue`).
 */
export function Tabs({ tabs, value, defaultValue, onChange, className }) {
  const [inner, setInner] = useState(defaultValue ?? tabs[0]?.id)
  const active = value ?? inner
  const baseId = useId()

  const select = (id) => {
    setInner(id)
    onChange?.(id)
  }

  const onKeyDown = (e, i) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = tabs[(i + dir + tabs.length) % tabs.length]
    select(next.id)
    document.getElementById(`${baseId}-tab-${next.id}`)?.focus()
  }

  return (
    <div className={className}>
      <div role="tablist" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-ink-200 [scrollbar-width:none]">
        {tabs.map((t, i) => {
          const selected = t.id === active
          return (
            <button
              key={t.id}
              id={`${baseId}-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                'relative -mb-px cursor-pointer px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition',
                selected ? 'text-forest-800' : 'text-ink-500 hover:text-ink-700',
              )}
            >
              {t.label}
              <span
                className={cn('absolute inset-x-3 bottom-0 h-0.5 rounded-full transition', selected ? 'bg-forest-700' : 'bg-transparent')}
              />
            </button>
          )
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          id={`${baseId}-panel-${t.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${t.id}`}
          hidden={t.id !== active}
          className="pt-4"
        >
          {t.id === active && t.content}
        </div>
      ))}
    </div>
  )
}
