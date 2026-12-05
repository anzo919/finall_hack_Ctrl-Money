import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Check, Clock, FileSignature, FileText, PartyPopper, Users, Wallet } from 'lucide-react'
import { Alert, Badge, Button, Card, CardHeader, Checkbox, FundingSuccess, Modal, Textarea, useToast } from '../../components'
import api, { apiError, fieldErrors } from '../../lib/api'
import { formatDate, formatTND } from '../../lib/format'

/** Approved terms, as the client sees them on the offer and the contract. */
function Terms({ r }) {
  const t = r.terms
  return (
    <dl className="grid grid-cols-3 gap-2 text-center">
      {[['Montant accordé', formatTND(t.approved_amount)], ['Durée', `${t.approved_months} mois`], ['Mensualité', formatTND(t.monthly_installment)]].map(([k, v]) => (
        <div key={k} className="rounded-xl bg-white/70 px-2 py-2.5">
          <dt className="text-[11px] text-ink-500">{k}</dt>
          <dd className="text-sm font-bold text-ink-900">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function useAction(r, onChange) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})
  const run = async (action, body, message) => {
    setBusy(true)
    setErrors({})
    try {
      const { data } = await api.post(`/credit/requests/${r.id}/${action}/`, body)
      if (message) toast(message)
      onChange(data)
    } catch (e) {
      setErrors(fieldErrors(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, errors, run }
}

function Waiting({ r }) {
  const navigate = useNavigate()
  const committee = r.status === 'PRE_COMMITTEE'
  return (
    <Card tone="sun">
      <CardHeader icon={committee ? Users : Clock} title={committee ? 'Votre dossier est en comité' : 'Étude de votre dossier'}
        subtitle={committee ? 'Le comité de financement décide : accord, refus ou demande de complément.' : `Votre dossier complet est étudié par ${r.institution}.`} />
      <ul className="space-y-2 text-sm text-ink-700">
        {r.visit_date && (
          <li className="flex items-center gap-2"><CalendarDays className="size-4 text-forest-700" aria-hidden />
            Visite de votre activité prévue le <strong>{formatDate(r.visit_date)}</strong>
          </li>
        )}
        {r.decision_due && (
          <li className="flex items-center gap-2"><Clock className="size-4 text-forest-700" aria-hidden />
            Réponse attendue avant le <strong>{formatDate(r.decision_due)}</strong>
            {r.is_renewal && <Badge size="sm">Renouvellement</Badge>}
          </li>
        )}
      </ul>
      <p className="mt-3 text-sm text-ink-700">Un garant ou un document ajouté maintenant renforce vos prochaines demandes.</p>
      <Button className="mt-4" variant="secondary" size="sm" onClick={() => navigate('/app')}>Retour au tableau de bord</Button>
    </Card>
  )
}

function Postponed({ r, onChange }) {
  const navigate = useNavigate()
  const [reply, setReply] = useState('')
  const { busy, errors, run } = useAction(r, onChange)
  return (
    <Card tone="sun">
      <CardHeader icon={FileText} title="Le comité demande un complément" subtitle="Votre demande reprendra dès que vous aurez répondu." />
      {r.client_message && <p className="mb-3 rounded-2xl bg-white/70 p-3 text-sm text-ink-700">{r.client_message}</p>}
      <p className="text-sm font-semibold text-ink-900">À fournir :</p>
      <ul className="mt-1 mb-4 list-disc space-y-1 pl-5 text-sm text-ink-700">
        {r.requested_items.map((i) => <li key={i}>{i}</li>)}
      </ul>
      <Button variant="secondary" size="sm" onClick={() => navigate('/app/documents')}>Ajouter des documents</Button>
      <div className="mt-4 space-y-3">
        <Textarea label="Votre réponse au comité" placeholder="Ex. : J’ai ajouté les factures d’octobre et novembre." value={reply}
          onChange={(e) => setReply(e.target.value)} error={errors.reply} />
        {errors.detail && <Alert tone="error">{errors.detail}</Alert>}
        <Button fullWidth disabled={busy || reply.trim().length < 5} onClick={() => run('reply', { reply }, 'Complément envoyé à l’institution.')}>
          {busy ? 'Envoi…' : 'Envoyer le complément'}
        </Button>
      </div>
    </Card>
  )
}

function OfferStage({ r, onChange }) {
  const { busy, errors, run } = useAction(r, onChange)
  const [confirmDecline, setConfirmDecline] = useState(false)
  return (
    <Card tone="leaf">
      <CardHeader icon={PartyPopper} title="Votre crédit est accordé !" subtitle={`Offre validée par ${r.institution}.`} />
      {r.client_message && <p className="mb-3 rounded-2xl bg-white/70 p-3 text-sm text-ink-700">{r.client_message}</p>}
      <Terms r={r} />
      {r.terms.approved_amount !== r.amount && (
        <p className="mt-2 text-xs text-ink-500">Vous aviez demandé {formatTND(r.amount)} sur {r.duration_months} mois.</p>
      )}
      {r.terms.conditions && <p className="mt-3 text-sm text-ink-700"><strong>Conditions :</strong> {r.terms.conditions}</p>}
      {errors.detail && <Alert className="mt-3" tone="error">{errors.detail}</Alert>}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button className="flex-1" disabled={busy} onClick={() => run('accept-offer', {}, 'Offre acceptée. Prochaine étape : la signature du contrat.')}>Accepter l’offre</Button>
        <Button variant="ghost" disabled={busy} onClick={() => setConfirmDecline(true)}>Décliner</Button>
      </div>
      <Modal open={confirmDecline} onClose={() => setConfirmDecline(false)} title="Décliner cette offre ?"
        footer={<><Button variant="ghost" onClick={() => setConfirmDecline(false)}>Retour</Button>
          <Button variant="danger" disabled={busy} onClick={() => { setConfirmDecline(false); run('decline-offer', {}, 'Offre déclinée.') }}>Décliner l’offre</Button></>}>
        <p className="text-sm text-ink-700">La demande sera close. Vous pourrez en faire une nouvelle plus tard.</p>
      </Modal>
    </Card>
  )
}

function ContractStage({ r, onChange }) {
  const { busy, errors, run } = useAction(r, onChange)
  const [read, setRead] = useState(false)
  const me = r.signers.find((s) => s.is_me)
  const waiting = r.signers.filter((s) => !s.signed && !s.is_me)
  return (
    <Card>
      <CardHeader icon={FileSignature} title="Signature du contrat" subtitle="Vous et chacun de vos garants signez le contrat." />
      <div className="rounded-2xl bg-leaf-50 p-3"><Terms r={r} /></div>
      <ul className="mt-4 space-y-2">
        {r.signers.map((s) => (
          <li key={s.name + s.role} className="flex items-center justify-between rounded-xl bg-cream-50 px-3 py-2 text-sm">
            <span><strong>{s.is_me ? 'Vous' : s.name}</strong> · {s.role === 'garant' ? 'garant' : 'emprunteur'}</span>
            {s.signed ? <Badge icon={Check}>Signé</Badge> : <Badge variant="sun">En attente</Badge>}
          </li>
        ))}
      </ul>
      {me && !me.signed ? (
        <div className="mt-4 space-y-3">
          <Checkbox checked={read} onChange={(e) => setRead(e.target.checked)}
            label={`J’ai lu le contrat et je m’engage à rembourser ${formatTND(r.terms.monthly_installment)} par mois pendant ${r.terms.approved_months} mois.`} />
          {(errors.detail || errors.read_contract) && <Alert tone="error">{errors.detail || errors.read_contract}</Alert>}
          <Button fullWidth disabled={!read || busy} onClick={() => run('sign', { read_contract: true }, 'Contrat signé.')}>Signer le contrat</Button>
        </div>
      ) : (
        waiting.length > 0 && <p className="mt-4 text-sm text-ink-700">Signature attendue : {waiting.map((s) => s.name).join(', ')}.</p>
      )}
    </Card>
  )
}

function Funded({ r, onChange }) {
  const toast = useToast()
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const nextDue = r.installments.find((i) => !i.paid)
  const pay = async () => {
    setPaying(true)
    setError('')
    try {
      const { data } = await api.post(`/credit/requests/${r.id}/repay/`)
      toast(`Échéance payée. Nouveau score : ${data.new_score}.`)
      onChange(data)
    } catch (e) {
      setError(apiError(e))
    } finally {
      setPaying(false)
    }
  }
  return (
    <div className="space-y-5">
      {r.status === 'CLOSED'
        ? <Alert tone="success">Crédit entièrement remboursé. Bravo ! Votre prochaine demande sera traitée en renouvellement, plus vite.</Alert>
        : <FundingSuccess amount={r.terms.approved_amount} onOpenWallet={() => toast('Ouverture de Kashy…')} />}
      <Card>
        <CardHeader icon={Wallet} title="Remboursements" subtitle="Chaque échéance payée à temps fait monter votre score." />
        <ul className="max-h-64 space-y-1.5 overflow-y-auto">
          {r.installments.map((i) => (
            <li key={i.number} className="flex items-center justify-between rounded-xl bg-cream-50 px-3 py-2 text-sm">
              <span>Échéance {i.number} · {formatDate(i.due_date)}</span>
              <span className="flex items-center gap-2 font-semibold">{formatTND(i.amount)} {i.paid && <Badge>Payée</Badge>}</span>
            </li>
          ))}
        </ul>
        {error && <Alert className="mt-3" tone="error">{error}</Alert>}
        {nextDue && <Button className="mt-4" fullWidth onClick={pay} disabled={paying}>Payer l’échéance {nextDue.number} avec Kashy</Button>}
      </Card>
    </div>
  )
}

/** Right-hand card on "Mes demandes": what is happening now, and what the client has to do. */
export function RequestStage({ r, onChange }) {
  if (r.social && r.status === 'SUBMITTED') {
    return (
      <Card tone="sun">
        <CardHeader icon={Clock} title="En attente du fonds solidaire" subtitle="À la fin du mois, l’association finance les projets les mieux classés de la région." />
      </Card>
    )
  }
  switch (r.status) {
    case 'POSTPONED': return <Postponed r={r} onChange={onChange} />
    case 'OFFER': return <OfferStage r={r} onChange={onChange} />
    case 'CONTRACT': return <ContractStage r={r} onChange={onChange} />
    case 'PAYMENT':
      return (
        <Card tone="leaf">
          <CardHeader icon={Wallet} title="Versement en préparation" subtitle={`Contrat complet. ${r.institution} valide le paiement, en général sous 24 h.`} />
          <Terms r={r} />
        </Card>
      )
    case 'DISBURSED':
    case 'CLOSED':
      return <Funded r={r} onChange={onChange} />
    default:
      return <Waiting r={r} />
  }
}
