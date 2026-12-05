import { useState } from 'react'
import { FileUp, ShieldCheck } from 'lucide-react'
import {
  ActivityHistory, Alert, Button, Card, CardHeader, EmptyState, FinancialInfoCard, GarantIllustration, GarantProfileCard, GuaranteeRequestCard,
  Input, Loading, PageBanner, VerifiedDocuments, useToast,
} from '../../components'
import api, { apiError, fieldErrors } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { formatTND } from '../../lib/format'
import { ContractsToSign } from './ContractsToSign'

function Application({ garant, onChange }) {
  const toast = useToast()
  const [form, setForm] = useState({ function: garant.role ?? '', company: garant.company ?? '', address: garant.address ?? '', monthly_income: garant.monthly_income || '' })
  const [doc, setDoc] = useState({ title: '', file: null })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const save = async () => {
    const { data } = await api.patch('/garant/profile/', form)
    onChange(data)
  }

  const upload = async () => {
    const fd = new FormData()
    fd.append('title', doc.title)
    fd.append('file', doc.file)
    try {
      await save()
      const { data } = await api.post('/garant/documents/', fd)
      onChange(data)
      setDoc({ title: '', file: null })
      toast('Document ajouté.')
    } catch (e) {
      setErrors(fieldErrors(e))
    }
  }

  const submit = async () => {
    setBusy(true)
    setErrors({})
    try {
      await save()
      const { data } = await api.post('/garant/submit/')
      onChange(data)
      toast('Profil de garant validé.')
    } catch (e) {
      setErrors({ ...fieldErrors(e), detail: apiError(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader icon={ShieldCheck} title="Devenir garant" subtitle="Partagez votre situation : vous pourrez ensuite vous porter garant pour vos proches." />
        <div className="space-y-3">
          <Input label="Fonction" showLabel value={form.function} onChange={set('function')} placeholder="Ex. Salarié titulaire" error={errors.function} />
          <Input label="Entreprise" showLabel value={form.company} onChange={set('company')} />
          <Input label="Adresse" showLabel value={form.address} onChange={set('address')} placeholder="Ville, gouvernorat" />
          <Input label="Revenu mensuel net (TND)" showLabel type="number" min="0" value={form.monthly_income} onChange={set('monthly_income')} error={errors.monthly_income} />
        </div>
      </Card>
      <Card>
        <CardHeader icon={FileUp} title="Justificatifs" subtitle="Fiches de paie, extraits bancaires, attestation d’emploi : 2 minimum." />
        <ul className="mb-4 space-y-2">
          {garant.documents?.map((d) => <li key={d.id} className="rounded-xl bg-leaf-50 px-3 py-2 text-sm font-semibold text-forest-800">✓ {d.title}</li>)}
        </ul>
        <div className="space-y-3">
          <Input label="Titre du document" showLabel value={doc.title} onChange={(e) => setDoc({ ...doc, title: e.target.value })} placeholder="Ex. 3 fiches de paie" />
          <input type="file" accept=".pdf,image/*" aria-label="Fichier" onChange={(e) => setDoc({ ...doc, file: e.target.files?.[0] ?? null })}
            className="block w-full text-sm text-ink-700 file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-leaf-100 file:px-4 file:py-2 file:font-semibold file:text-forest-800" />
          <Button variant="soft" size="sm" disabled={!doc.title || !doc.file} onClick={upload}>Ajouter le document</Button>
        </div>
        {errors.detail && <Alert tone="error" className="mt-4">{errors.detail}</Alert>}
        <Button className="mt-5" fullWidth disabled={busy} onClick={submit}>{busy ? 'Validation…' : 'Soumettre pour validation'}</Button>
        <p className="mt-2 text-xs text-ink-500">Un historique Kashy important (plus de 3 000 TND par mois) suffit aussi à valider votre profil.</p>
      </Card>
    </div>
  )
}

export function GarantSpace() {
  const toast = useToast()
  const profile = useApi('/garant/profile/')
  const incoming = useApi('/garant/requests/')

  if (!profile.data) return <Loading />
  const g = profile.data
  const active = g.status === 'active'

  const decide = async (r, decision) => {
    try {
      await api.post(`/garant/requests/${r.id}/${decision}/`)
      toast(decision === 'accept' ? `Vous vous portez garant pour ${r.from}.` : 'Demande déclinée.')
      await Promise.all([incoming.reload(), profile.reload()])
    } catch (e) {
      toast(apiError(e), 'error')
    }
  }

  const pending = incoming.data?.filter((r) => r.status === 'pending') ?? []
  const past = incoming.data?.filter((r) => r.status !== 'pending') ?? []

  return (
    <>
      <PageBanner title="Profil de Garant" subtitle="Un garant fiable pour renforcer les dossiers de financement" illustration={<GarantIllustration className="h-full max-h-40 w-auto" />} />
      {!active ? (
        <Application garant={g} onChange={profile.setData} />
      ) : (
        <>
          <ContractsToSign onSigned={profile.reload} />
          {pending.length > 0 && (
            <section aria-label="Demandes reçues" className="grid gap-5 md:grid-cols-2">
              {pending.map((r) => (
                <GuaranteeRequestCard key={r.id} request={r} onAccept={() => decide(r, 'accept')} onDecline={() => decide(r, 'decline')} />
              ))}
            </section>
          )}
          <GarantProfileCard garant={g} status="active" />
          {g.documents.length > 0 && <VerifiedDocuments documents={g.documents} onView={(d) => window.open(d.url, '_blank', 'noopener')} />}
          <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
            <FinancialInfoCard
              items={[
                { id: 'income', label: 'Revenu Mensuel Estimé', value: formatTND(g.monthly_income) },
                { id: 'stability', label: 'Stabilité de Revenus', value: g.stability, highlight: true },
                { id: 'commitments', label: 'Engagements en cours', value: g.committed ? formatTND(g.committed) : g.commitments || 'Aucun' },
                { id: 'capacity', label: 'Capacité de Garantie', value: `Jusqu’à ${formatTND(g.capacity)}` },
              ]}
            />
            <ActivityHistory steps={g.history} note="Votre profil est disponible pour garantir une demande de financement." />
          </div>
          {pending.length === 0 && (
            <EmptyState icon={ShieldCheck} title="Aucune demande en attente">Quand un proche vous demande d’être son garant, la demande apparaît ici.</EmptyState>
          )}
          {past.length > 0 && (
            <Card>
              <CardHeader title="Garanties données" />
              <ul className="divide-y divide-cream-200 text-sm">
                {past.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="font-semibold">{r.from}</span>
                    <span>{formatTND(r.amount)} · {r.status === 'accepted' ? 'Acceptée' : 'Déclinée'}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </>
  )
}
