import { useEffect } from 'react'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Logo } from '../illustrations'
import { HelpCard } from './HelpCard'

/**
 * Forest-green navigation rail.
 * items = [{ key, label, icon, badge? }]
 * On < lg screens it becomes an off-canvas drawer controlled by `open` / `onClose`.
 */
export function Sidebar({ items, activeKey, onNavigate, open = false, onClose, showHelp = true, onContact }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <>
      {/* backdrop (mobile only) */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-forest-950/40 backdrop-blur-sm transition-opacity lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={cn(
          'fixed inset-y-0 start-0 z-50 flex w-72 flex-col bg-gradient-to-b from-forest-800 via-forest-800 to-forest-900 text-white transition-transform duration-300 lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:translate-x-0 lg:rtl:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full',
        )}
        aria-label="Navigation principale"
      >
        <div className="flex items-center justify-between bg-cream-50 px-5 py-4 lg:py-5">
          <Logo />
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 cursor-pointer place-items-center rounded-full text-ink-700 hover:bg-cream-200 lg:hidden"
            aria-label="Fermer le menu"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-6">
          <ul className="space-y-1.5">
            {items.map(({ key, label, icon: Icon, badge, agentTarget }) => {
              const active = key === activeKey
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate?.(key)
                      onClose?.()
                    }}
                    aria-current={active ? 'page' : undefined}
                    data-agent-target={agentTarget}
                    className={cn(
                      'flex w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-start text-[15px] font-medium transition',
                      active ? 'bg-sun-400 font-semibold text-forest-900 shadow-sun' : 'text-white/85 hover:bg-white/10 hover:text-white',
                    )}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden />
                    <span className="flex-1">{label}</span>
                    {badge != null && (
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-bold',
                          active ? 'bg-forest-900 text-white' : 'bg-sun-400 text-forest-900',
                        )}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        {showHelp && (
          <div className="p-3">
            <HelpCard onContact={onContact} />
          </div>
        )}
      </aside>
    </>
  )
}
