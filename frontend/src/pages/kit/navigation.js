import { CircleHelp, FileText, Bell, LayoutDashboard, Settings, ShieldCheck, User, Users, HandHeart, ClipboardList } from 'lucide-react'

export const navItems = [
  { key: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { key: 'profile', label: 'Mon Profil', icon: User },
  { key: 'garants', label: 'Mes Garants', icon: ShieldCheck },
  { key: 'group', label: 'Mon Groupe', icon: Users },
  { key: 'requests', label: 'Mes Demandes', icon: ClipboardList },
  { key: 'documents', label: 'Mes Documents', icon: FileText },
  { key: 'solidarity', label: 'Solidarité', icon: HandHeart },
  { key: 'notifications', label: 'Notifications', icon: Bell, badge: 2 },
  { key: 'settings', label: 'Paramètres', icon: Settings },
  { key: 'help', label: 'Aide', icon: CircleHelp },
]

export const currentUser = { name: 'Maram Farhat' }
