import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, LogOut, Menu, Search } from 'lucide-react'
import { Avatar } from '../ui'

export function Topbar({ user, notifications = 0, onMenu, onSearch, onLogout, showSearch = false, title }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (e) => !menuRef.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-cream-200 bg-cream-100/85 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
      <button type="button" onClick={onMenu} className="grid size-10 cursor-pointer place-items-center rounded-full text-ink-700 hover:bg-cream-200 lg:hidden" aria-label="Ouvrir le menu">
        <Menu className="size-5" />
      </button>

      {showSearch ? (
        <form
          role="search"
          className="relative max-w-md flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            onSearch?.(new FormData(e.currentTarget).get('q'))
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
          <input name="q" type="search" placeholder="Rechercher..." aria-label="Rechercher"
            className="h-11 w-full rounded-full border border-transparent bg-white/80 pr-4 pl-11 text-sm shadow-card placeholder:text-ink-400 focus:border-sun-400 focus:ring-4 focus:ring-sun-100 focus:outline-none" />
        </form>
      ) : (
        <p className="truncate text-sm font-semibold text-ink-700">{title}</p>
      )}

      <div className="ml-auto flex items-center gap-1 sm:gap-3">
        <button type="button" className="relative grid size-10 cursor-pointer place-items-center rounded-full text-ink-700 hover:bg-cream-200" aria-label={`Notifications (${notifications})`}>
          <Bell className="size-5" />
          {notifications > 0 && <span className="absolute top-2 right-2.5 size-2.5 rounded-full bg-red-500 ring-2 ring-cream-100" />}
        </button>
        <div className="relative" ref={menuRef}>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu"
            className="flex cursor-pointer items-center gap-2 rounded-full p-1 pr-2 hover:bg-cream-200">
            <Avatar src={user.avatar} name={user.name} size={36} />
            <span className="hidden text-sm font-semibold sm:inline">{user.name}</span>
            <ChevronDown className="hidden size-4 text-ink-500 sm:block" aria-hidden />
          </button>
          {open && (
            <div role="menu" className="absolute right-0 mt-2 w-56 animate-fade-up rounded-2xl border border-cream-200 bg-white p-2 shadow-lift">
              <p className="px-3 py-2 text-xs text-ink-500">{user.subtitle}</p>
              <button role="menuitem" type="button" onClick={onLogout}
                className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-ink-700 hover:bg-cream-100">
                <LogOut className="size-4" aria-hidden /> Se déconnecter
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
