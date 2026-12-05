import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'

/** Accessible dialog: Escape and backdrop close it, focus moves inside on open. */
export function Modal({ open, onClose, title, children, footer, className }) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    if (!open) return undefined
    const prev = document.activeElement
    const first = ref.current?.querySelector('input, select, textarea, button:not([data-close])')
    first?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-forest-950/40 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn('relative max-h-[92dvh] w-full max-w-lg animate-fade-up overflow-y-auto rounded-t-[var(--radius-card)] bg-white p-5 shadow-lift sm:rounded-[var(--radius-card)] sm:p-6', className)}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-lg font-bold text-ink-900">{title}</h2>
          <button type="button" data-close onClick={onClose} className="grid size-9 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-cream-100" aria-label="Fermer">
            <X className="size-5" />
          </button>
        </div>
        {children}
        {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>
  )
}
