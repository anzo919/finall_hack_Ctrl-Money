import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Building2, ClipboardList, FileText, HandHeart, LayoutDashboard, ShieldCheck, UserRoundCheck, Users,
} from 'lucide-react'
import { AppShell, Loading, useToast } from '../components'
import { homeFor, useAuth } from '../context/AuthContext'

const NAV = {
  borrower: [
    { key: '/app', label: 'Tableau de bord', icon: LayoutDashboard },
    { key: '/app/onboarding', label: 'Mon profil', icon: UserRoundCheck },
    { key: '/app/documents', label: 'Mes documents', icon: FileText },
    { key: '/app/garants', label: 'Mes garants', icon: ShieldCheck },
    { key: '/app/group', label: 'Mon groupe', icon: Users },
    { key: '/app/requests', label: 'Mes demandes', icon: ClipboardList },
    { key: '/solidarity', label: 'Solidarité', icon: HandHeart },
    { key: '/garant', label: 'Devenir garant', icon: Building2 },
  ],
  garant: [
    { key: '/garant', label: 'Espace garant', icon: ShieldCheck },
    { key: '/solidarity', label: 'Solidarité', icon: HandHeart },
  ],
  lender_agent: [{ key: '/lender', label: 'Demandes de crédit', icon: ClipboardList }],
  org: [
    { key: '/org', label: 'Fonds solidaire', icon: HandHeart },
  ],
}

const ROLE_LABEL = { borrower: 'Emprunteur', garant: 'Garant', lender_agent: 'Agent', org: 'Organisation solidaire' }

/** Guards a group of routes by role and wraps them in the AppShell. */
export function RoleLayout({ roles }) {
  const { user, loading, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()

  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />

  const items = NAV[user.role] ?? []
  const active = [...items].sort((a, b) => b.key.length - a.key.length).find((i) => location.pathname === i.key || location.pathname.startsWith(`${i.key}/`))
  const subtitle = user.institution ? `${ROLE_LABEL[user.role]} · ${user.institution.name}` : `${ROLE_LABEL[user.role]}${user.region ? ` · ${user.region}` : ''}`

  return (
    <AppShell
      navItems={items}
      activeKey={active?.key}
      onNavigate={(key) => navigate(key)}
      user={{ name: user.name, subtitle }}
      title={subtitle}
      onLogout={() => {
        logout()
        navigate('/login')
      }}
      onContact={() => toast('Notre équipe vous rappelle sous 24 h.')}
    >
      <Outlet />
    </AppShell>
  )
}
