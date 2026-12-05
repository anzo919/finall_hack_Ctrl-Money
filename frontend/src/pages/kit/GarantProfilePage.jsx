import { useNavigate } from 'react-router-dom'
import {
  AppShell,
  PageBanner,
  GarantIllustration,
  GarantProfileCard,
  VerifiedDocuments,
  FinancialInfoCard,
  ActivityHistory,
} from '../../components'
import { garant } from '../../data/mock'
import { currentUser, navItems } from './navigation'

/** "Profil de Garant" screen, built only from shared components. */
export function GarantProfilePage() {
  const navigate = useNavigate()
  const onNavigate = () => navigate('/kit')
  return (
    <AppShell navItems={navItems} activeKey="garants" onNavigate={onNavigate} user={currentUser} notifications={2}>
      <PageBanner
        title="Profil de Garant"
        subtitle="Un garant fiable pour renforcer votre dossier de financement"
        onBack={() => onNavigate?.('dashboard')}
        illustration={<GarantIllustration className="h-full max-h-40 w-auto" />}
      />
      <GarantProfileCard garant={garant} status="active" />
      <VerifiedDocuments documents={garant.documents} />
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <FinancialInfoCard items={garant.finance} />
        <ActivityHistory steps={garant.history} note="Votre profil est désormais disponible pour garantir une demande de financement." />
      </div>
    </AppShell>
  )
}
