import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, BadgeCheck, Check, FileText, IdCard, Rocket, ShieldCheck, Sprout, UserRound, Users } from 'lucide-react'
import {
  Alert, Badge, Button, Card, CardHeader, IdentityVerification, Input, KashyLogo, Loading, Select, Textarea, useToast,
} from '../../components'
import { useAuth } from '../../context/AuthContext'
import { useApi } from '../../hooks/useApi'
import api, { apiError } from '../../lib/api'
import { REGIONS } from '../../lib/constants'
import { formatPhone } from '../../lib/format'
import { BankSection } from './BankSection'

/** Score points still to win for a step (scoring.engine.next_steps), or a check once done. */
function Points({ step }) {
  if (!step) return null
  return step.done ? <Badge icon={Check} size="md">Fait</Badge> : <Badge variant="sun" size="md">+{step.points} pts</Badge>
}

const GARANT = {
  none: ['Pas encore demandé', 'outline'],
  draft: ['Demande commencée', 'outline'],
  pending: ['En validation', 'sun'],
  active: ['Label accordé', 'success'],
  rejected: ['À compléter', 'sun'],
}

/**
 * « Mon profil »: one section per source of trust. Each can be done in any order, whenever the
 * person wants, and shows the score points it brings. The guided onboarding is only a first pass.
 */
export function Profile() {
  const navigate = useNavigate()
  const toast = useToast()
  const { user, refreshUser } = useAuth()
  const profile = useApi('/profile/')
  const score = useApi('/score/')
  const docs = useApi('/documents/')
  const [info, setInfo] = useState(null)
  const [project, setProject] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const { hash } = useLocation()
  const ready = Boolean(profile.data && score.data)

  // Score actions link to a section (#bank, #identity…): bring it into view once the page is drawn.
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
  }, [ready, hash])

  if (!ready) return <Loading />
  const p = profile.data
  const steps = Object.fromEntries(score.data.next_steps.map((s) => [s.id, s]))
  const form = info ?? { region: user.region || '', activity: user.activity || '' }
  const docCount = docs.data?.documents?.length ?? 0
  const map = p.activity_map
  const [garantLabel, garantTone] = GARANT[user.garant] ?? GARANT.none

  const run = async (key, fn, success) => {
    setBusy(key)
    setError('')
    try {
      await fn()
      if (success) toast(success)
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusy('')
    }
  }

  const sendIdentity = ([first, second]) =>
    run('identity', async () => {
      const fd = new FormData()
      fd.append('id_photo', first)
      fd.append('id_photo_2', second)
      await api.post('/profile/identity/', fd)
      await Promise.all([profile.reload(), score.reload()])
    }, 'Identité vérifiée.')

  const saveInfo = () =>
    run('info', async () => {
      await api.patch('/me/', form)
      await refreshUser()
      setInfo(null)
      await score.reload()
    }, 'Informations enregistrées.')

  const saveProject = () =>
    run('project', async () => {
      await api.patch('/profile/', { project_description: project })
      await Promise.all([profile.reload(), score.reload()])
      setProject(null)
    }, 'Projet enregistré.')

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Mon profil</h1>
          <p className="mt-1 text-sm text-ink-700">
            Profil complété à <strong>{score.data.completion} %</strong> · score <strong>{score.data.score}</strong>. Chaque section renforce votre dossier, dans l’ordre que vous voulez.
          </p>
        </div>
        {score.data.completion < 100 && (
          <Button variant="ghost" size="sm" leftIcon={Rocket} onClick={() => navigate('/app/onboarding')}>Parcours guidé</Button>
        )}
      </div>
      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card id="info" className="scroll-mt-24">
          <CardHeader icon={UserRound} title="Informations personnelles" subtitle="Votre nom, numéro et CIN viennent de votre inscription." />
          <dl className="mb-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-ink-500">Nom</dt><dd className="font-semibold text-ink-900">{user.name}</dd></div>
            <div><dt className="text-xs text-ink-500">Téléphone</dt><dd className="font-semibold text-ink-900">+216 {formatPhone(user.phone)}</dd></div>
            <div><dt className="text-xs text-ink-500">CIN</dt><dd className="font-semibold text-ink-900">{user.cin || '—'}</dd></div>
            <div><dt className="text-xs text-ink-500">Type de compte</dt><dd className="font-semibold text-ink-900">Particulier{user.garant === 'active' ? ' · garant' : ''}</dd></div>
          </dl>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Gouvernorat" options={REGIONS} placeholder="Choisir…" value={form.region} onChange={(e) => setInfo({ ...form, region: e.target.value })} />
            <Input label="Activité" showLabel value={form.activity} placeholder="Ex. tisserande" onChange={(e) => setInfo({ ...form, activity: e.target.value })} />
          </div>
          {info && <Button className="mt-3" size="sm" variant="secondary" disabled={busy === 'info'} onClick={saveInfo}>Enregistrer</Button>}
        </Card>

        <div id="identity" className="scroll-mt-24">
          {p.identity_status === 'verified' ? (
            <Card>
              <CardHeader icon={IdCard} title="Identité" subtitle="Les deux faces de votre CIN ont été vérifiées." aside={<Points step={steps.identity} />} />
            </Card>
          ) : (
            <IdentityVerification onValidate={sendIdentity} loading={busy === 'identity'} verified={false} />
          )}
        </div>

        <Card id="kashy" className="scroll-mt-24">
          <CardHeader
            title="Portefeuille Kashy"
            subtitle="Vos crédits y sont versés et vos échéances en partent. Son historique compte dans votre score."
            aside={<Points step={steps.kashy} />}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0a1527] p-4 text-[#f4f7ee]">
            <KashyLogo markClassName="size-8" wordClassName="h-[18px] text-[#f4f7ee]" />
            <span className="text-sm font-semibold">{user.wallet?.wallet_id} · +216 {formatPhone(user.phone)}</span>
          </div>
          <Button className="mt-3" variant="ghost" size="sm" rightIcon={ArrowRight} onClick={() => navigate('/app')}>Voir mon solde</Button>
        </Card>

        <div id="bank" className="scroll-mt-24" data-agent-target="profile-bank">
          <BankSection profile={p} onChange={() => Promise.all([profile.reload(), score.reload()])} points={steps.bank?.points} />
        </div>

        <Card id="documents" className="scroll-mt-24">
          <CardHeader icon={FileText} title="Documents et carte d’activité" subtitle="Factures, cahier de ventes, STEG… Ajoutez-en quand vous voulez : la carte se met à jour." aside={<Points step={steps.documents} />} />
          <ul className="mb-4 space-y-1.5 text-sm text-ink-700">
            <li><strong className="text-ink-900">{docCount}</strong> document{docCount > 1 ? 's' : ''} envoyé{docCount > 1 ? 's' : ''}</li>
            {map?.has_evidence && <li>Couverture du dossier : <strong className="text-ink-900">{map.quality?.coverage?.label ?? '—'}</strong></li>}
            {map?.pending > 0 && <li className="font-semibold text-sun-700">{map.pending} information{map.pending > 1 ? 's' : ''} à confirmer</li>}
          </ul>
          <Button size="sm" rightIcon={ArrowRight} onClick={() => navigate('/app/documents')}>{docCount ? 'Ajouter ou vérifier mes pièces' : 'Ajouter mes documents'}</Button>
        </Card>

        <Card id="project" className="scroll-mt-24" data-agent-target="profile-project">
          <CardHeader icon={Sprout} title="Mon projet" subtitle="Ce que le crédit va changer. Il apparaît dans votre dossier." aside={<Points step={steps.project} />} />
          <Textarea
            data-agent-target="project-input"
            label="Mon projet"
            value={project ?? p.project_description}
            placeholder="Ex. Acheter un deuxième métier à tisser pour livrer deux boutiques de plus."
            onChange={(e) => setProject(e.target.value)}
          />
          {project != null && <Button data-agent-target="project-save" data-agent-final className="mt-3" size="sm" variant="secondary" disabled={busy === 'project'} onClick={saveProject}>Enregistrer</Button>}
        </Card>

        <Card id="social" className="scroll-mt-24">
          <CardHeader icon={Users} title="Confiance sociale" subtitle="Un garant ou un groupe de garantie rassure les institutions." />
          <div className="space-y-2">
            <button type="button" onClick={() => navigate('/app/garants')} className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-cream-200 px-3 py-2.5 text-start text-sm hover:bg-cream-50">
              <span className="flex items-center gap-2 font-semibold text-ink-900"><ShieldCheck className="size-4 text-forest-700" aria-hidden /> Demander un garant</span>
              <Points step={steps.garant} />
            </button>
            <button type="button" onClick={() => navigate('/app/group')} className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-cream-200 px-3 py-2.5 text-start text-sm hover:bg-cream-50">
              <span className="flex items-center gap-2 font-semibold text-ink-900"><Users className="size-4 text-forest-700" aria-hidden /> Rejoindre un groupe de garantie</span>
              <Points step={steps.group} />
            </button>
          </div>
        </Card>

        <Card id="garant" className="scroll-mt-24">
          <CardHeader
            icon={BadgeCheck}
            title="Label garant"
            subtitle="Se porter garant pour ses proches. Le label s’obtient sur demande : identité, Kashy, score et revenu justifié, puis validation."
            aside={<Badge variant={garantTone} size="md">{garantLabel}</Badge>}
          />
          <Button size="sm" variant={user.garant === 'active' ? 'ghost' : 'secondary'} rightIcon={ArrowRight} onClick={() => navigate('/garant')}>
            {user.garant === 'active' ? 'Mon espace garant' : user.garant === 'pending' ? 'Suivre ma demande' : 'Voir les critères et demander'}
          </Button>
        </Card>
      </div>
    </>
  )
}
