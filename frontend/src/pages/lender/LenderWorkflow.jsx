import { useState } from 'react'
import { Banknote, CalendarDays, Check, ClipboardCheck, Clock, FileSignature, Gavel, Lock, MessageSquare, Users } from 'lucide-react'
import { Alert, Badge, Button, Card, CardHeader, Checkbox, Input, Textarea, WizardStepper, useToast } from '../../components'
import api, { fieldErrors } from '../../lib/api'
import { formatDate, formatTND } from '../../lib/format'

const DECISIONS = [
  { id: 'accord', label: 'Accord' },
  { id: 'ajournement', label: 'Ajournement' },
  { id: 'refus', label: 'Refus' },
]

function useLenderAction(req, onChange) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})
  const run = async (action, body, message) => {
    setBusy(true)
    setErrors({})
    try {
      const { data } = await api.post(`/lender/requests/${req.id}/${action}/`, body)
      onChange(data)
      if (message) toast(message)
      return true
    } catch (e) {
      setErrors(fieldErrors(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, errors, run }
}

function Done({ ok, children }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {ok ? <Check className="size-4 text-forest-600" aria-hidden /> : <span className="size-4 rounded-full border-2 border-ink-200" aria-hidden />}
      <span className={ok ? 'text-ink-900' : 'text-ink-500'}>{children}</span>
    </li>
  )
}

/** Visit, moral check and analysis, then the opinion sent to the committee. */
function Instruction({ req, onChange }) {
  const i = req.internal
  const f = req.file
  const [form, setForm] = useState({
    visit_date: i.visit_date ?? '', visit_done: i.visit_done, visit_notes: i.visit_notes,
    morality_notes: i.morality_notes, analysis_notes: i.analysis_notes,
  })
  const [op, setOp] = useState({ amount: String(req.amount), duration_months: String(req.duration_months), conditions: '', note: '' })
  const { busy, errors, run } = useLenderAction(req, onChange)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const save = () => run('instruction', form, 'Instruction enregistrée.')
  const ready = form.visit_done && form.morality_notes.trim() && form.analysis_notes.trim()
  const social = [
    ...f.guarantees.map((g) => `Garant : ${g.garant} (${formatTND(g.amount)})`),
    f.group && `Groupe : ${f.group.name} (${f.group.combinedScore}/100, ${f.group.activeCount} membres)`,
  ].filter(Boolean)

  return (
    <>
      {req.client_reply && (
        <Alert tone="info" title="Complément reçu du client">{req.client_reply}</Alert>
      )}
      <Card tone="sun">
        <CardHeader icon={ClipboardCheck} title="Instruction du dossier" subtitle="Visite, enquête de moralité, étude et analyse." />
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-bold text-ink-900">1. Visite et collecte</legend>
            <div className="grid items-end gap-3 sm:grid-cols-2">
              <Input label="Date de visite (visible par le client)" showLabel type="date" icon={CalendarDays} value={form.visit_date} onChange={set('visit_date')} error={errors.visit_date} />
              <Checkbox checked={form.visit_done} onChange={set('visit_done')} label="Visite effectuée" />
            </div>
            <Textarea label="Constat de visite (interne)" placeholder="Local, stock, équipement, voisinage…" value={form.visit_notes} onChange={set('visit_notes')} />
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-bold text-ink-900">2. Enquête de moralité</legend>
            {social.length > 0 && (
              <ul className="rounded-xl bg-white/70 p-2.5 text-xs text-ink-700">
                <li className="font-semibold text-ink-900">Déjà dans le dossier Tamweel+ :</li>
                {social.map((x) => <li key={x}>• {x}</li>)}
              </ul>
            )}
            <Textarea label="Réputation, références (interne)" placeholder="Voisins, fournisseurs, garants contactés…" value={form.morality_notes} onChange={set('morality_notes')} />
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-sm font-bold text-ink-900">3. Étude et analyse</legend>
            <Textarea label="Analyse (interne)" placeholder="Capacité de remboursement, marge, risques…" value={form.analysis_notes} onChange={set('analysis_notes')} />
          </fieldset>
          <Button variant="secondary" fullWidth disabled={busy} onClick={save}>Enregistrer l’instruction</Button>
        </div>
      </Card>

      <Card>
        <CardHeader icon={Users} title="Avis pour le comité" subtitle="Pré-comité : votre proposition, présentée avec le dossier." />
        <ul className="mb-4 space-y-1">
          <Done ok={i.visit_done}>Visite effectuée</Done>
          <Done ok={!!i.morality_notes}>Enquête de moralité</Done>
          <Done ok={!!i.analysis_notes}>Étude et analyse</Done>
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Montant proposé (TND)" showLabel type="number" value={op.amount} onChange={(e) => setOp({ ...op, amount: e.target.value })} error={errors.amount} />
          <Input label="Durée (mois)" showLabel type="number" value={op.duration_months} onChange={(e) => setOp({ ...op, duration_months: e.target.value })} error={errors.duration_months} />
        </div>
        <div className="mt-3 space-y-3">
          <Input label="Conditions (vues par le client)" showLabel placeholder="Ex. : facture du matériel après achat" value={op.conditions} onChange={(e) => setOp({ ...op, conditions: e.target.value })} />
          <Textarea label="Avis motivé (interne)" value={op.note} onChange={(e) => setOp({ ...op, note: e.target.value })} error={errors.note} />
          {errors.detail && <Alert tone="error">{errors.detail}</Alert>}
          <Button fullWidth leftIcon={Gavel} disabled={busy || !ready || !op.note.trim()}
            onClick={async () => { if (await run('instruction', form)) run('opinion', op, 'Dossier présenté au comité.') }}>
            Présenter au comité
          </Button>
          {!ready && <p className="text-xs text-ink-500">Terminez la visite, la moralité et l’analyse d’abord.</p>}
        </div>
      </Card>
    </>
  )
}

function Committee({ req, onChange }) {
  const o = req.internal.opinion
  const [d, setD] = useState({
    decision: 'accord', amount: String(o.amount), duration_months: String(o.duration_months), conditions: o.conditions,
    minutes: '', client_message: '', requested_items: '',
  })
  const { busy, errors, run } = useLenderAction(req, onChange)
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value })
  const submit = () => run('committee', {
    ...d, requested_items: d.requested_items.split('\n').map((x) => x.trim()).filter(Boolean),
  }, { accord: 'Accord enregistré. L’offre est envoyée au client.', refus: 'Refus enregistré.', ajournement: 'Ajournement envoyé au client.' }[d.decision])

  return (
    <Card tone="sun">
      <CardHeader icon={Gavel} title="Comité de financement" subtitle="Enregistrez la décision et le PV." />
      <div className="mb-4 rounded-2xl bg-white/70 p-3 text-sm">
        <p className="font-semibold text-ink-900">Avis de {o.by} : {formatTND(o.amount)} sur {o.duration_months} mois</p>
        <p className="mt-1 text-ink-700">{o.note}</p>
        {o.conditions && <p className="mt-1 text-ink-500">Conditions : {o.conditions}</p>}
      </div>
      <div role="radiogroup" aria-label="Décision" className="grid grid-cols-3 gap-2">
        {DECISIONS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={d.decision === x.id} onClick={() => setD({ ...d, decision: x.id })}
            className={'cursor-pointer rounded-xl border px-2 py-2.5 text-sm font-semibold transition ' +
              (d.decision === x.id ? 'border-forest-700 bg-forest-700 text-white' : 'border-cream-300 bg-white text-ink-700 hover:bg-cream-100')}>
            {x.label}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {d.decision === 'accord' && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Montant accordé (TND)" showLabel type="number" value={d.amount} onChange={set('amount')} error={errors.amount} />
              <Input label="Durée (mois)" showLabel type="number" value={d.duration_months} onChange={set('duration_months')} error={errors.duration_months} />
            </div>
            <Input label="Conditions (vues par le client)" showLabel value={d.conditions} onChange={set('conditions')} />
          </>
        )}
        {d.decision === 'ajournement' && (
          <Textarea label="Pièces ou informations à fournir (une par ligne, vues par le client)" value={d.requested_items} onChange={set('requested_items')} error={errors.requested_items} />
        )}
        <Textarea label="Message au client" placeholder={d.decision === 'refus' ? 'Expliquez simplement la raison du refus.' : 'Optionnel'}
          value={d.client_message} onChange={set('client_message')} error={errors.client_message} />
        <Textarea label="PV du comité (interne)" value={d.minutes} onChange={set('minutes')} error={errors.minutes} />
        {errors.detail && <Alert tone="error">{errors.detail}</Alert>}
        <Button fullWidth variant={d.decision === 'refus' ? 'danger' : 'primary'} disabled={busy} onClick={submit}>Enregistrer la décision</Button>
      </div>
    </Card>
  )
}

function Payment({ req, onChange }) {
  const { busy, errors, run } = useLenderAction(req, onChange)
  const i = req.internal
  return (
    <Card tone="sun">
      <CardHeader icon={Banknote} title="Validation du paiement" subtitle="Deuxième niveau de validation avant le versement sur Kashy." />
      <dl className="mb-4 space-y-1 text-sm">
        <div className="flex justify-between"><dt className="text-ink-500">Montant</dt><dd className="font-bold">{formatTND(req.terms.approved_amount)}</dd></div>
        <div className="flex justify-between"><dt className="text-ink-500">Décision enregistrée par</dt><dd className="font-semibold">{i.decided_by}</dd></div>
      </dl>
      {i.can_validate_payment ? (
        <Button fullWidth leftIcon={Banknote} disabled={busy} onClick={() => run('validate-payment', {}, 'Paiement validé, fonds versés sur Kashy.')}>
          Valider et verser {formatTND(req.terms.approved_amount)}
        </Button>
      ) : (
        <Alert tone="info">Double validation : un autre agent de l’institution doit valider ce paiement.</Alert>
      )}
      {errors.detail && <Alert className="mt-3" tone="error">{errors.detail}</Alert>}
    </Card>
  )
}

function Waiting({ icon, title, children }) {
  return (
    <Card>
      <CardHeader icon={icon} title={title} />
      <div className="text-sm text-ink-700">{children}</div>
    </Card>
  )
}

/** Internal record of the work already done: shown once the file has left instruction. */
function InternalRecord({ req }) {
  const i = req.internal
  const rows = [
    ['Visite', i.visit_date && `${formatDate(i.visit_date)}${i.visit_done ? ' (effectuée)' : ''}`, i.visit_notes],
    ['Moralité', null, i.morality_notes],
    ['Analyse', null, i.analysis_notes],
    ['Avis', i.opinion && `${formatTND(i.opinion.amount)} · ${i.opinion.duration_months} mois — ${i.opinion.by}`, i.opinion?.note],
    ['PV du comité', i.decided_by && `${{ accord: 'Accord', refus: 'Refus', ajournement: 'Ajournement' }[i.decision] ?? ''} — ${i.decided_by}`, i.committee_minutes],
  ].filter(([, head, body]) => head || body)
  if (!rows.length) return null
  return (
    <Card>
      <CardHeader icon={Lock} title="Dossier interne" subtitle="Jamais visible par le client." />
      <dl className="space-y-3 text-sm">
        {rows.map(([k, head, body]) => (
          <div key={k}>
            <dt className="font-semibold text-ink-900">{k}{head && <span className="font-normal text-ink-500"> · {head}</span>}</dt>
            {body && <dd className="mt-0.5 whitespace-pre-line text-ink-700">{body}</dd>}
          </div>
        ))}
      </dl>
    </Card>
  )
}

function Journal({ req }) {
  return (
    <Card>
      <CardHeader icon={Clock} title="Journal" subtitle="Les lignes avec un cadenas ne sont pas montrées au client." />
      <ol className="space-y-2 text-sm">
        {req.internal.events.map((e, n) => (
          <li key={n} className="flex items-start gap-2">
            {e.public ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-forest-600" aria-hidden /> : <Lock className="mt-0.5 size-3.5 shrink-0 text-ink-400" aria-label="Interne" />}
            <span className="flex-1">{e.label}{e.actor && <span className="text-ink-500"> · {e.actor}</span>}</span>
            <span className="shrink-0 text-xs text-ink-400">{formatDate(e.at)}</span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** Right-hand column of the institution's file: where the request is, and the form for the current stage. */
export function LenderWorkflow({ req, onChange }) {
  const s = req.status
  const signers = req.signers ?? []
  return (
    <div className="space-y-5">
      <WizardStepper steps={req.stages.map((name, id) => ({ id, name }))} currentStep={req.stage_index} reachedStep={req.stage_index} />
      {req.sla && (
        <Alert tone={req.sla.late ? 'error' : 'info'} title={req.sla.label}>
          {s === 'PAYMENT' ? 'Paiement à valider sous 24 h une fois le contrat complet.' : `Délai de décision : ${req.is_renewal ? '3 jours (renouvellement)' : '5 jours (nouveau dossier)'}.`}
        </Alert>
      )}
      {s === 'INSTRUCTION' && <Instruction key={req.internal.events.length} req={req} onChange={onChange} />}
      {s === 'PRE_COMMITTEE' && <Committee req={req} onChange={onChange} />}
      {s === 'POSTPONED' && (
        <Waiting icon={MessageSquare} title="En attente du complément client">
          <ul className="list-disc ps-5">{req.requested_items.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="mt-2 text-ink-500">Le dossier revient en instruction dès que le client répond.</p>
        </Waiting>
      )}
      {s === 'OFFER' && <Waiting icon={FileSignature} title="Offre envoyée">Le client doit accepter {formatTND(req.terms.approved_amount)} sur {req.terms.approved_months} mois.</Waiting>}
      {s === 'CONTRACT' && (
        <Waiting icon={FileSignature} title="Signature du contrat">
          <ul className="space-y-1.5">
            {signers.map((x) => (
              <li key={x.name + x.role} className="flex justify-between"><span>{x.name} · {x.role === 'garant' ? 'garant' : 'emprunteur'}</span>
                {x.signed ? <Badge icon={Check}>Signé</Badge> : <Badge variant="sun">En attente</Badge>}</li>
            ))}
          </ul>
        </Waiting>
      )}
      {s === 'PAYMENT' && <Payment req={req} onChange={onChange} />}
      {['DISBURSED', 'CLOSED'].includes(s) && (
        <Alert tone="success" title={s === 'CLOSED' ? 'Crédit remboursé' : 'Fonds versés'}>
          {formatTND(req.terms.approved_amount)} sur Kashy ({req.kashy_tx}). Validé par {req.internal.validated_by ?? '—'}.
        </Alert>
      )}
      {s === 'REJECTED' && <Alert tone="error" title="Demande refusée">{req.client_message}</Alert>}
      {s === 'WITHDRAWN' && <Alert tone="info" title="Demande retirée par le client">Le motif éventuel figure dans le journal.</Alert>}
      {s !== 'INSTRUCTION' && <InternalRecord req={req} />}
      <Journal req={req} />
    </div>
  )
}
