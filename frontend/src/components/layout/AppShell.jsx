import { useState } from 'react'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

/**
 * Authenticated layout: sidebar + top bar + scrollable content.
 * Sidebar is a drawer below the `lg` breakpoint.
 */
export function AppShell({
  navItems, activeKey, onNavigate, user, notifications, notificationItems, onNotificationsOpen, onNotificationSelect,
  onLogout, onContact, title, language, children,
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex min-h-dvh bg-cream-100">
      <Sidebar items={navItems} activeKey={activeKey} onNavigate={onNavigate} open={open} onClose={() => setOpen(false)} onContact={onContact} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={user} notifications={notifications} notificationItems={notificationItems}
          onNotificationsOpen={onNotificationsOpen} onNotificationSelect={onNotificationSelect} onMenu={() => setOpen(true)} onLogout={onLogout} title={title} language={language} />
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">{children}</main>
      </div>
    </div>
  )
}
