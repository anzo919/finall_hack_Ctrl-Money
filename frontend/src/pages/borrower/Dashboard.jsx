import { useNavigate } from 'react-router-dom'
import { ArrowRight, TrendingUp } from 'lucide-react'
import {
  ActivityGraph, Alert, Badge, Button, Card, DashboardOverview, FinancialProfile, KashyWalletCard, Loading, RequestTracker, Recommendations,
} from '../../components'
import { useAuth } from '../../context/AuthContext'
import { useApi } from '../../hooks/useApi'
import { ACTION_ROUTES } from './actions'
import { currentRequest } from '../../lib/credit'

export function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const score = useApi('/score/')
  const offers = useApi('/offers/recommended/')
  const profile = useApi('/profile/')
  const requests = useApi('/credit/requests/')
  const wallet = useApi('/wallet/')

  if (score.loading && !score.data) return <Loading />
  if (score.error) return <Alert tone="error">{score.error}</Alert>
  const s = score.data
  const open = currentRequest(requests.data)
  const steps = [...s.next_steps].sort((a, b) => a.done - b.done).slice(0, 4).map((x) => ({ label: x.title, done: x.done }))
  const delta = s.previous != null ? s.score - s.previous : null
  const eligible = offers.data?.offers.filter((o) => o.eligible) ?? []
  const todo = open && {
    POSTPONED: ['Le comité demande un complément', 'Ajoutez les documents demandés et répondez pour relancer votre demande.'],
    OFFER: ['Votre crédit est accordé !', 'Consultez l’offre et acceptez-la pour passer à la signature.'],
    CONTRACT: open.signers?.some((x) => x.is_me && !x.signed) && ['Contrat à signer', 'Signez votre contrat pour recevoir les fonds sur Kashy.'],
  }[open.status]

  return (
    <>
      {todo && (
        <Alert tone={open.status === 'POSTPONED' ? 'info' : 'success'} title={todo[0]}
          action={<Button size="sm" rightIcon={ArrowRight} onClick={() => navigate('/app/requests')}>Voir ma demande</Button>}>
          {todo[1]}
        </Alert>
      )}
      {s.completion < 50 && (
        <Alert tone="info" title="Complétez votre profil" action={<Button size="sm" rightIcon={ArrowRight} onClick={() => navigate('/app/profile')}>Continuer</Button>}>
          Chaque étape rend votre dossier plus solide auprès des institutions.
        </Alert>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2" data-agent-target="dashboard-score">
          <DashboardOverview user={{ firstName: user.first_name || user.name, name: user.name, score: s.score, completion: s.completion }} steps={steps} />
          {delta > 0 && (
            <p className="flex items-center gap-2 px-2 text-sm text-forest-700">
              <TrendingUp className="size-4" aria-hidden /> <strong>+{delta} points</strong> depuis votre dernière action
            </p>
          )}
        </div>
        <div data-agent-target="dashboard-wallet"><KashyWalletCard wallet={wallet.data} /></div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <FinancialProfile
          score={s.score}
          level={s.level}
          strengths={s.strengths}
          axes={s.axes}
          sources={s.sources}
          actions={s.next_steps}
          onSelectAction={(a) => navigate(ACTION_ROUTES[a.id] ?? '/app')}
        />
        {open ? (
          <div className="space-y-2">
            <RequestTracker steps={open.timeline} title={`Demande · ${open.institution ?? 'Fonds solidaire'}`} />
            <Button variant="ghost" size="sm" rightIcon={ArrowRight} onClick={() => navigate('/app/requests')}>Voir le détail</Button>
          </div>
        ) : eligible.length ? (
          <Recommendations offers={eligible.slice(0, 3)} onSelect={() => navigate('/app/requests')} onFilter={() => navigate('/app/requests')} />
        ) : offers.data ? (
          <Card tone="leaf">
            <p className="font-bold text-ink-900">Pas encore éligible ? <Badge variant="sun">Fonds solidaire</Badge></p>
            <p className="mt-1 text-sm text-ink-700">
              Les offres des institutions s’ouvrent à partir d’un score de {Math.min(...offers.data.offers.map((o) => o.min_score))}. En attendant, le fonds solidaire de votre région peut financer votre projet.
            </p>
            <Button className="mt-4" variant="secondary" size="sm" onClick={() => navigate('/app/requests?social=1')}>Faire une demande solidaire</Button>
          </Card>
        ) : null}
      </div>
      {profile.data?.activity_map?.has_evidence ? (
        <ActivityGraph
          data={profile.data.activity_map}
          subtitle="Ce que vos documents montrent de votre activité. Cliquez pour explorer et voir les pièces."
          onAddDocuments={() => navigate('/app/documents')}
        />
      ) : (
        <Card tone="sun">
          <p className="font-bold text-ink-900">Votre carte d’activité</p>
          <p className="mt-1 text-sm text-ink-700">Ajoutez vos factures et une note vocale : l’IA dessinera qui sont vos fournisseurs, vos clients et vos revenus.</p>
          <Button className="mt-4" size="sm" onClick={() => navigate('/app/documents')}>Ajouter mes documents</Button>
        </Card>
      )}
    </>
  )
}
