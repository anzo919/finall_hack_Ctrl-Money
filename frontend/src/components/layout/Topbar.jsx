import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, LogOut, Menu, Search } from 'lucide-react'
import { Avatar, LanguageSwitch } from '../ui'

const timeAgo = (iso) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'À l’instant'
  if (min < 60) return `Il y a ${min} min`
  if (min < 60 * 24) return `Il y a ${Math.round(min / 60)} h`
  return new Date(iso).toLocaleDateString('fr-FR')
}

/**
 * `notifications` is the unread count. Pass `notificationItems` to make the bell open a list;
 * `onNotificationsOpen` runs when it opens, `onNotificationSelect(item)` when one is clicked.
 * `language` ({ value, options, onChange }) shows the language switch.
 */
export function Topbar({
  user, notifications = 0, notificationItems, onNotificationsOpen, onNotificationSelect,
  onMenu, onSearch, onLogout, showSearch = false, title, language,
}) {
  const [open, setOpen] = useState(false)
  const [bellOpen, setBellOpen] = useState(false)
  const menuRef = useRef(null)
  const bellRef = useRef(null)

  useEffect(() => {
    if (!bellOpen) return undefined
    const close = (e) => !bellRef.current?.contains(e.target) && setBellOpen(false)
    const esc = (e) => e.key === 'Escape' && setBellOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [bellOpen])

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
          <Search className="pointer-events-none absolute top-1/2 start-4 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
          <input name="q" type="search" placeholder="Rechercher..." aria-label="Rechercher"
            className="h-11 w-full rounded-full border border-transparent bg-white/80 pe-4 ps-11 text-sm shadow-card placeholder:text-ink-400 focus:border-sun-400 focus:ring-4 focus:ring-sun-100 focus:outline-none" />
        </form>
      ) : (
        <p className="truncate text-sm font-semibold text-ink-700">{title}</p>
      )}

      <div className="ms-auto flex items-center gap-1 sm:gap-3">
        {language && <LanguageSwitch compact {...language} />}
        <div className="relative" ref={bellRef}>
          <button type="button" aria-label={`Notifications (${notifications} non lues)`} aria-expanded={bellOpen} aria-haspopup="dialog"
            onClick={() => {
              if (!notificationItems) return
              setBellOpen((v) => !v)
              if (!bellOpen) onNotificationsOpen?.()
            }}
            className="relative grid size-10 cursor-pointer place-items-center rounded-full text-ink-700 hover:bg-cream-200">
            <Bell className="size-5" />
            {notifications > 0 && (
              <span className="absolute top-1 end-1 grid min-w-[18px] place-items-center rounded-full bg-red-500 px-1 text-[10px] leading-[18px] font-bold text-white ring-2 ring-cream-100">
                {notifications > 9 ? '9+' : notifications}
              </span>
            )}
          </button>
          {bellOpen && notificationItems && (
            <div role="dialog" aria-label="Notifications"
              className="fixed inset-x-3 top-16 animate-fade-up rounded-2xl border border-cream-200 bg-white p-2 shadow-lift sm:absolute sm:inset-x-auto sm:top-auto sm:end-0 sm:mt-2 sm:w-96">
              <p className="px-3 py-2 text-sm font-bold text-ink-900">Notifications</p>
              {notificationItems.length === 0 ? (
                <p className="px-3 pb-3 text-sm text-ink-500">Aucune notification pour le moment.</p>
              ) : (
                <ul className="max-h-[60vh] overflow-y-auto">
                  {notificationItems.map((n) => (
                    <li key={n.id}>
                      <button type="button"
                        onClick={() => {
                          setBellOpen(false)
                          onNotificationSelect?.(n)
                        }}
                        className={`flex w-full cursor-pointer gap-3 rounded-xl px-3 py-2.5 text-start hover:bg-cream-100 ${n.read ? '' : 'bg-sun-50'}`}>
                        <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-red-500'}`} aria-hidden />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-ink-900">{n.title}</span>
                          {n.body && <span className="block text-xs text-ink-500">{n.body}</span>}
                          <span className="block text-[11px] text-ink-400">{timeAgo(n.created_at)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        <div className="relative" ref={menuRef}>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu"
            className="flex cursor-pointer items-center gap-2 rounded-full p-1 pe-2 hover:bg-cream-200">
            <Avatar src={user.avatar} name={user.name} size={36} />
            <span className="hidden text-sm font-semibold sm:inline">{user.name}</span>
            <ChevronDown className="hidden size-4 text-ink-500 sm:block" aria-hidden />
          </button>
          {open && (
            <div role="menu" className="absolute end-0 mt-2 w-56 animate-fade-up rounded-2xl border border-cream-200 bg-white p-2 shadow-lift">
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
