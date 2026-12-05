import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Building2, FileText, ShieldCheck, Wallet } from 'lucide-react'
import {
  ActivityGraph, Alert, Avatar, Badge, Card, CardHeader, CheckItem, GuaranteeGroupCard, Loading, RadarChart, ScoreBreakdown, ScoreRing,
} from '../../components'
import { useApi } from '../../hooks/useApi'
import { STATUS_BADGE } from '../../lib/credit'
import { formatDate, formatTND } from '../../lib/format'
import { LenderWorkflow } from './LenderWorkflow'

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
  const r = useApi(`/lender/requests/${id}/`)

  if (r.loading && !r.data) return <Loading />
  if (r.error) return <Alert tone="error">{r.error}</Alert>
  const req = r.data
  const f = req.file
  const s = f.score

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
            <Badge variant={STATUS_BADGE[req.status]}>{req.status_label}</Badge>
            {req.is_renewal && <Badge variant="neutral">Renouvellement</Badge>}
          </div>
          <p className="text-sm text-ink-500">{[f.borrower.activity, f.borrower.region, `CIN ${f.borrower.cin}`].filter(Boolean).join(' · ')}</p>
          <p className="mt-2 text-sm text-ink-900">
            Demandé : <strong>{formatTND(req.amount)}</strong> sur {req.duration_months} mois · {req.offer?.product}
            {req.internal.decision === 'accord' && <> · Accordé : <strong>{formatTND(req.terms.approved_amount)}</strong> sur {req.terms.approved_months} mois</>}
          </p>
          <p className="text-sm text-ink-700">« {req.purpose} »</p>
        </div>
        <ScoreRing value={s.score} size={104} label={`Score ${s.score} sur 100`} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-5">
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
          {f.activity_map?.pillars && <ActivityGraph data={f.activity_map} title="Carte de l’activité" subtitle="Informations confirmées par l’emprunteur, chacune reliée à sa pièce d’origine." audience="lender" />}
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

        <div className="min-w-0 space-y-5">
          <LenderWorkflow req={req} onChange={r.setData} />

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
