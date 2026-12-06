import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ClipboardList, FileText, HandHeart, LayoutDashboard, UserRoundCheck, Users,
} from 'lucide-react'
import { AppShell, Loading, useToast } from '../components'
import { homeFor, useAuth } from '../context/AuthContext'
import { useNotifications } from '../hooks/useNotifications'
import { AgentProvider } from '../context/AgentContext'
import { Assistant } from './assistant/Assistant'
import { lang, LANGS, setLang } from '../lib/i18n'

const NAV = {
  borrower: [
    { key: '/app', label: 'Tableau de bord', icon: LayoutDashboard },
    { key: '/app/profile', label: 'Mon profil', icon: UserRoundCheck, agentTarget: 'nav-profile' },
    { key: '/app/documents', label: 'Mes documents', icon: FileText, agentTarget: 'nav-documents' },
    { key: '/app/requests', label: 'Mes demandes', icon: ClipboardList, agentTarget: 'nav-requests' },
    { key: '/solidarity', label: 'Solidarité', icon: HandHeart },
  ],
  lender_agent: [{ key: '/lender', label: 'Demandes de crédit', icon: ClipboardList }],
  org: [
    { key: '/org', label: 'Fonds solidaire', icon: HandHeart },
    { key: '/solidarity', label: 'Solidarité', icon: Users },
  ],
}

const ROLE_LABEL = { borrower: 'Particulier', lender_agent: 'Agent', org: 'Organisation caritative' }

/** Guards a group of routes by role and wraps them in the AppShell. */
export function RoleLayout({ roles }) {
  const { user, loading, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const bell = useNotifications(Boolean(user))

  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />
  // The app runs on the Kashy wallet: people and charities link or create one before anything else.
  if (user.wallet && user.wallet.status !== 'linked') return <Navigate to="/connect/kashy" replace />

  const items = NAV[user.role] ?? []
  // The guided onboarding, garants, group and the garant label are sections of « Mon profil ».
  const inProfile = ['/app/onboarding', '/app/garants', '/app/group', '/garant'].some((p) => location.pathname.startsWith(p))
  const path = inProfile ? '/app/profile' : location.pathname
  const active = [...items].sort((a, b) => b.key.length - a.key.length).find((i) => path === i.key || path.startsWith(`${i.key}/`))
  const role = `${ROLE_LABEL[user.role]}${user.garant === 'active' ? ' · garant' : ''}`
  const subtitle = user.institution ? `${role} · ${user.institution.name}` : `${role}${user.region ? ` · ${user.region}` : ''}`

  return (
    <AgentProvider>
    <AppShell
      language={{ value: lang, options: LANGS, onChange: setLang }}
      navItems={items}
      activeKey={active?.key}
      onNavigate={(key) => navigate(key)}
      user={{ name: user.name, subtitle }}
      title={subtitle}
      notifications={bell.unread}
      notificationItems={bell.items}
      onNotificationsOpen={bell.reload}
      onNotificationSelect={(n) => {
        if (!n.read) bell.markRead(n.id)
        if (n.link) navigate(n.link)
      }}
      onLogout={() => {
        logout()
        navigate('/login')
      }}
      onContact={() => toast('Notre équipe vous rappelle sous 24 h.')}
    >
      <Outlet />
      {user.role === 'borrower' && <Assistant />}
    </AppShell>
    </AgentProvider>
  )
}
