import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Banknote, Building2, Check, FileText, ShieldCheck, Wallet, X } from 'lucide-react'
import {
  ActivityMindMap, Alert, Avatar, Badge, Button, Card, CardHeader, CheckItem, GuaranteeGroupCard, Loading, RadarChart, RequestTracker,
  ScoreBreakdown, ScoreRing, Textarea, useToast,
} from '../../components'
import api, { apiError } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { formatDate, formatTND } from '../../lib/format'

const BADGE = { SUBMITTED: 'sun', EVALUATING: 'sun', APPROVED: 'success', DISBURSED: 'successSolid', REJECTED: 'danger' }

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-3 py-2 text-sm">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right font-semibold text-ink-900">{value}</dd>
    </div>
  )
}

export function LenderFile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const r = useApi(`/lender/requests/${id}/`)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  if (r.loading && !r.data) return <Loading />
  if (r.error) return <Alert tone="error">{r.error}</Alert>
  const req = r.data
  const f = req.file
  const s = f.score

  const act = async (action) => {
    setBusy(true)
    try {
      const { data } = await api.post(`/lender/requests/${id}/${action}/`, { note })
      r.setData(data)
      toast({ approve: 'Demande approuvée.', reject: 'Demande refusée.', disburse: 'Fonds versés sur le portefeuille Kashy.' }[action])
    } catch (e) {
      toast(apiError(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => navigate('/lender')} className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-700 hover:text-forest-700">
        <ArrowLeft className="size-4" aria-hidden /> Toutes les demandes
      </button>

      <Card className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <Avatar name={f.borrower.name} size={72} verified={f.borrower.identity_verified} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-ink-900">{f.borrower.name}</h1>
            <Badge variant={BADGE[req.status]}>{req.status_label}</Badge>
          </div>
          <p className="text-sm text-ink-500">{[f.borrower.activity, f.borrower.region, `CIN ${f.borrower.cin}`].filter(Boolean).join(' · ')}</p>
          <p className="mt-2 text-sm text-ink-900"><strong>{formatTND(req.amount)}</strong> sur {req.duration_months} mois · {req.offer?.product}</p>
          <p className="text-sm text-ink-700">« {req.purpose} »</p>
        </div>
        <ScoreRing value={s.score} size={104} label={`Score ${s.score} sur 100`} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Score de confiance" subtitle="Calculé avec les pondérations de votre institution." aside={<Badge variant="sun">{s.level}</Badge>} />
            <div className="grid items-center gap-5 md:grid-cols-[1fr_minmax(0,14rem)]">
              <ScoreBreakdown sources={s.sources} />
              <RadarChart axes={s.axes} className="mx-auto max-w-56" />
            </div>
            {s.strengths.length > 0 && (
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">{s.strengths.map((x) => <CheckItem key={x}>{x}</CheckItem>)}</ul>
            )}
          </Card>
          {f.activity_map && <ActivityMindMap data={f.activity_map} title="Carte de l’activité" subtitle="Générée par l’IA à partir des documents et notes vocales de l’emprunteur" />}
          <Card>
            <CardHeader icon={FileText} title="Informations confirmées" subtitle="Extraites des documents par l’IA, puis confirmées par l’emprunteur." />
            {f.facts.length ? (
              <dl className="divide-y divide-cream-200">{f.facts.map((x) => <Row key={x.id} label={x.label} value={x.value} />)}</dl>
            ) : <p className="text-sm text-ink-500">Aucune information confirmée.</p>}
            {f.documents.length > 0 && (
              <>
                <p className="mt-5 mb-2 text-sm font-bold text-ink-900">Documents ({f.documents.length})</p>
                <ul className="space-y-1.5 text-sm">
                  {f.documents.map((d, i) => (
                    <li key={i} className="flex flex-wrap justify-between gap-2 rounded-xl bg-cream-50 px-3 py-2">
                      <span><Badge variant="neutral">{d.kind}</Badge> <span className="ml-1">{d.counterparty ?? d.name}</span></span>
                      <span className="font-semibold">{d.amount != null ? formatTND(d.amount) : '—'} <span className="font-normal text-ink-400">{formatDate(d.date)}</span></span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card tone={req.status === 'EVALUATING' || req.status === 'SUBMITTED' ? 'sun' : 'white'}>
            <CardHeader title="Décision" />
            {['SUBMITTED', 'EVALUATING'].includes(req.status) && (
              <>
                <Textarea label="Note (visible par l’emprunteur)" value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Button variant="danger" leftIcon={X} disabled={busy} onClick={() => act('reject')}>Refuser</Button>
                  <Button variant="secondary" leftIcon={Check} disabled={busy} onClick={() => act('approve')}>Approuver</Button>
                </div>
              </>
            )}
            {req.status === 'APPROVED' && (
              <Button fullWidth leftIcon={Banknote} disabled={busy} onClick={() => act('disburse')}>Verser {formatTND(req.amount)} sur Kashy</Button>
            )}
            {req.decision_note && <p className="mt-4 rounded-2xl bg-cream-50 p-3 text-sm text-ink-700">{req.decision_note}</p>}
            <div className="mt-5"><RequestTracker steps={req.timeline} title="Suivi" subtitle="Étapes de la demande" /></div>
          </Card>

          <Card>
            <CardHeader icon={ShieldCheck} title="Garanties" />
            {f.guarantees.length ? f.guarantees.map((g, i) => (
              <div key={i} className="flex items-center gap-3 rounded-2xl bg-leaf-50 p-3">
                <Avatar name={g.garant} size={40} verified />
                <div className="min-w-0 flex-1"><p className="font-bold text-ink-900">{g.garant}</p><p className="text-xs text-ink-500">{g.function}</p></div>
                <p className="font-bold text-forest-800">{formatTND(g.amount)}</p>
              </div>
            )) : <p className="text-sm text-ink-500">Aucun garant.</p>}
          </Card>
          {f.group && <GuaranteeGroupCard group={f.group} />}

          <Card>
            <CardHeader icon={Wallet} title="Kashy (90 jours)" />
            {f.kashy ? (
              <dl className="divide-y divide-cream-200">
                <Row label="Volume mensuel" value={formatTND(f.kashy.monthly_volume)} />
                <Row label="Transactions" value={f.kashy.tx_count_90d} />
                <Row label="Régularité" value={`${Math.round(f.kashy.regularity * 100)} % des semaines`} />
                <Row label="Factures payées" value={f.kashy.bills_paid_90d} />
              </dl>
            ) : <p className="text-sm text-ink-500">Portefeuille non connecté.</p>}
          </Card>
          <Card>
            <CardHeader icon={Building2} title="Rapport bancaire" />
            {f.bank ? (
              <dl className="divide-y divide-cream-200">
                <Row label="Banque" value={f.bank.bank} />
                <Row label="Ancienneté" value={`${f.bank.account_age_months} mois`} />
                <Row label="Solde moyen" value={formatTND(f.bank.average_balance)} />
                <Row label="Revenu régulier" value={f.bank.regular_income ? 'Oui' : 'Non'} />
                <Row label="Incidents (12 mois)" value={f.bank.incidents_12m} />
              </dl>
            ) : <p className="text-sm text-ink-500">Pas de compte bancaire vérifié. Le dossier repose sur Kashy et les documents.</p>}
          </Card>
        </div>
      </div>
    </>
  )
}
