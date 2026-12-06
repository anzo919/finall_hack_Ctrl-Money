import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { HandHeart } from 'lucide-react'
import {
  Alert, Badge, Button, Card, CardHeader, Checkbox, Input, Loading, Modal, OfferDetail, Recommendations, RequestTracker,
  Select, Textarea, useToast,
} from '../../components'
import { useAuth } from '../../context/AuthContext'
import api, { fieldErrors } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { currentRequest, hasStageCard, STATUS_BADGE, WITHDRAWABLE } from '../../lib/credit'
import { formatDate, formatTND } from '../../lib/format'
import { RequestStage } from './RequestStage'

const LEVELS = [{ value: '1', label: 'Faible' }, { value: '2', label: 'Moyen' }, { value: '3', label: 'Élevé' }]

function ApplyModal({ offer, social, open, onClose, onDone }) {
  const empty = { amount: '', duration_months: social ? '12' : String(offer?.min_months ?? 12), purpose: '', urgency: '2', local_impact: '2', consent: false }
  const [form, setForm] = useState(empty)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const submit = async () => {
    setBusy(true)
    setErrors({})
    try {
      const { data } = await api.post('/credit/requests/', { ...form, offer: offer?.id, social })
      setForm(empty)
      onDone(data)
    } catch (e) {
      setErrors(fieldErrors(e))
    } finally {
      setBusy(false)
    }
  }

  const months = social
    ? [6, 12, 18, 24]
    : [offer.min_months, 6, 12, 18, 24, 36, 48, 60, offer.max_months].filter((m) => m >= offer.min_months && m <= offer.max_months).sort((a, b) => a - b)
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={social ? 'Demande au fonds solidaire' : `Demande · ${offer?.institution}`}
      footer={<><Button variant="ghost" onClick={onClose}>Annuler</Button><Button data-agent-target="credit-submit" data-agent-final disabled={!form.consent || busy} onClick={submit}>{busy ? 'Envoi…' : 'Envoyer ma demande'}</Button></>}
    >
      <div className="space-y-3">
        {(errors.detail || errors.offer) && <Alert tone="error">{errors.detail || errors.offer}</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input data-agent-target="credit-amount" label="Montant (TND)" showLabel type="number" min="100" value={form.amount} onChange={set('amount')} error={errors.amount}
            hint={social ? 'Jusqu’à 10 000 TND' : `Jusqu’à ${formatTND(offer.maxAmount)}`} />
          <Select data-agent-target="credit-duration" label="Durée" options={[...new Set(months)].map((m) => ({ value: String(m), label: `${m} mois` }))} value={form.duration_months} onChange={set('duration_months')} error={errors.duration_months} />
        </div>
        <Textarea data-agent-target="credit-purpose" label="À quoi servira ce crédit ?" value={form.purpose} onChange={set('purpose')} error={errors.purpose} />
        {social && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Urgence du besoin" options={LEVELS} value={form.urgency} onChange={set('urgency')} />
            <Select label="Impact pour votre quartier" options={LEVELS} value={form.local_impact} onChange={set('local_impact')} />
          </div>
        )}
        <div data-agent-target="credit-consent"><Checkbox checked={form.consent} onChange={set('consent')}
          label={social ? 'J’accepte que l’association de ma région consulte mon dossier.' : `J’accepte de partager mon dossier complet (score, documents, garants) avec ${offer?.institution}.`} /></div>
        {errors.consent && <p className="text-xs text-red-600">{errors.consent}</p>}
      </div>
    </Modal>
  )
}

/** The client takes their request back, before the contract. The IMF sees the reason in its journal. */
function WithdrawModal({ request, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      await api.post(`/credit/requests/${request.id}/withdraw/`, { reason })
      onDone()
    } catch (e) {
      setError(fieldErrors(e).detail ?? 'Le retrait n’a pas abouti. Réessayez.')
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Retirer ma demande ?"
      footer={<><Button variant="ghost" onClick={onClose}>Garder ma demande</Button><Button variant="danger" disabled={busy} onClick={submit}>{busy ? 'Retrait…' : 'Retirer ma demande'}</Button></>}
    >
      <div className="space-y-3">
        {error && <Alert tone="error">{error}</Alert>}
        <p className="text-sm text-ink-700">
          {request.institution ?? 'Le fonds solidaire'} arrêtera l’étude de votre dossier. Vous pourrez faire une nouvelle demande juste après.
        </p>
        <Textarea label="Pourquoi la retirez-vous ? (facultatif)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
      </div>
    </Modal>
  )
}

export function Requests() {
  const { user } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const offers = useApi('/offers/recommended/')
  const requests = useApi('/credit/requests/')
  const [selected, setSelected] = useState(null)
  const [modal, setModal] = useState(params.get('social') ? 'social' : null)
  const [withdrawing, setWithdrawing] = useState(false)

  if (!offers.data || !requests.data) return <Loading />
  const current = currentRequest(requests.data)
  const latest = requests.data[0]
  const offer = selected ?? offers.data.offers.find((o) => o.recommended) ?? offers.data.offers[0]
  const onChange = () => {
    requests.reload()
    offers.reload()
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Mes demandes</h1>

      {current ? (
        <div className={hasStageCard(current) ? 'grid gap-5 lg:grid-cols-2' : 'space-y-5'}>
          <div className="space-y-5">
            <Card>
              <CardHeader title={current.institution ?? 'Fonds de solidarité'} subtitle={current.purpose} aside={<Badge variant={STATUS_BADGE[current.status]}>{current.status_label}</Badge>} />
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[current.terms ? ['Accordé', formatTND(current.terms.approved_amount)] : ['Demandé', formatTND(current.amount)],
                  ['Durée', `${current.terms?.approved_months ?? current.duration_months} mois`], ['Envoyée le', formatDate(current.created_at)]].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-cream-50 px-2 py-2.5"><dt className="text-[11px] text-ink-500">{k}</dt><dd className="text-sm font-bold text-ink-900">{v}</dd></div>
                ))}
              </dl>
              {WITHDRAWABLE.includes(current.status) && (
                <div className="mt-3 flex justify-end">
                  <Button variant="danger" size="sm" onClick={() => setWithdrawing(true)}>Retirer ma demande</Button>
                </div>
              )}
            </Card>
            <RequestTracker steps={current.timeline} />
          </div>
          {hasStageCard(current) && <RequestStage r={current} onChange={onChange} />}
        </div>
      ) : (
        <>
          {latest?.status === 'REJECTED' && (
            <Alert tone="error" title={`Votre demande à ${latest.institution} n’a pas été retenue`}>
              {latest.client_message} Vous pouvez renforcer votre profil puis faire une nouvelle demande.
            </Alert>
          )}
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-12">
            <div className="xl:col-span-4">
              <Recommendations offers={offers.data.offers} onSelect={setSelected} onFilter={() => {}} itemTarget={(o) => `offer-${o.id}`} />
            </div>
            <div className="md:col-span-2 xl:col-span-8">
              {offer && (
                <>
                  <OfferDetail offer={offer} score={offers.data.score} activity={user.activity} onApply={() => setModal('offer')} applyTarget="offer-apply" />
                  {!offer.eligible && <Alert className="mt-3" tone="info">Score minimum pour cette offre : {offer.min_score}. Le vôtre : {offers.data.score}.</Alert>}
                </>
              )}
            </div>
          </div>
          <Card tone="leaf">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <HandHeart className="mt-0.5 size-6 shrink-0 text-forest-700" aria-hidden />
                <div>
                  <p className="font-bold text-ink-900">Fonds solidaire de {user.region || 'votre région'}</p>
                  <p className="text-sm text-ink-700">Chaque mois, les dons financent les projets les plus utiles pour la région, même avec un score en construction.</p>
                </div>
              </div>
              <Button data-agent-target="request-solidarity" variant="secondary" onClick={() => setModal('social')}>Demande solidaire</Button>
            </div>
          </Card>
        </>
      )}

      {requests.data.filter((r) => r.id !== current?.id).length > 0 && (
        <Card>
          <CardHeader title="Historique" />
          <ul className="divide-y divide-cream-200 text-sm">
            {requests.data.filter((r) => r.id !== current?.id).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="flex-1 font-semibold">{r.institution ?? 'Fonds solidaire'} · {formatTND(r.amount)}</span>
                <span className="text-ink-500">{formatDate(r.created_at)}</span>
                <Badge variant={STATUS_BADGE[r.status]}>{r.status_label}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {withdrawing && current && (
        <WithdrawModal
          request={current}
          onClose={() => setWithdrawing(false)}
          onDone={() => {
            setWithdrawing(false)
            toast('Demande retirée. Vous pouvez en faire une nouvelle.')
            onChange()
          }}
        />
      )}

      {modal && (
        <ApplyModal
          key={`${modal}-${offer?.id}`}
          open
          social={modal === 'social'}
          offer={offer}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null)
            toast('Demande envoyée. Vous serez notifié à chaque étape.')
            requests.reload()
          }}
        />
      )}
    </>
  )
}
