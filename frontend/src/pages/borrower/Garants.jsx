import { useState } from 'react'
import { Phone, Search, ShieldCheck } from 'lucide-react'
import {
  Alert, Avatar, Badge, Button, Card, CardHeader, EmptyState, GarantIllustration, Input, Loading, PageBanner, Select, Textarea, useToast,
} from '../../components'
import api, { apiError, fieldErrors } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { formatDate, formatTND } from '../../lib/format'
import { BackToProfile } from './BackToProfile'

const STATUS = { pending: ['sun', 'En attente'], accepted: ['success', 'Acceptée'], declined: ['neutral', 'Déclinée'], cancelled: ['neutral', 'Annulée'] }

export function Garants() {
  const toast = useToast()
  const list = useApi('/guarantees/requests/')
  const offers = useApi('/offers/recommended/')
  const [phone, setPhone] = useState('')
  const [found, setFound] = useState(null)
  const [form, setForm] = useState({ amount: '', duration_months: '24', institution_name: '', message: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const lookup = async (e) => {
    e.preventDefault()
    setErrors({})
    setFound(null)
    try {
      const { data } = await api.get('/users/lookup/', { params: { phone } })
      setFound(data)
    } catch (err) {
      setErrors({ phone: apiError(err) })
    }
  }

  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      await api.post('/guarantees/requests/', { garant_phone: phone, ...form })
      toast(`Demande envoyée à ${found.name}.`)
      setFound(null)
      setPhone('')
      setForm({ amount: '', duration_months: '24', institution_name: '', message: '' })
      list.reload()
    } catch (err) {
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
  }

  const cancel = async (id) => {
    await api.post(`/guarantees/requests/${id}/cancel/`)
    list.reload()
  }

  const institutions = [...new Set((offers.data?.offers ?? []).map((o) => o.institution))]

  return (
    <>
      <BackToProfile section="social" />
      <PageBanner title="Mes garants" subtitle="Une personne de confiance se porte garante : votre score et votre dossier en sortent renforcés." illustration={<GarantIllustration className="h-full max-h-40 w-auto" />} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={ShieldCheck} title="Demander un garant" subtitle="Le garant doit avoir un profil validé sur Tamweel+." />
          <form className="flex items-end gap-2" onSubmit={lookup}>
            <Input data-agent-target="garant-phone" label="Numéro du garant" icon={Phone} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone || errors.garant_phone} required />
            <Button data-agent-target="garant-search" type="submit" variant="outline" size="icon" className="mb-0.5 size-11" aria-label="Rechercher"><Search className="size-4" /></Button>
          </form>
          {found && (
            <form className="mt-5 space-y-3" onSubmit={send}>
              <div className="flex items-center gap-3 rounded-2xl bg-leaf-50 p-3">
                <Avatar name={found.name} size={44} />
                <div>
                  <p className="font-bold text-ink-900">{found.name}</p>
                  <p className="text-xs text-ink-500">{found.region}</p>
                </div>
              </div>
              {errors.detail && <Alert tone="error">{errors.detail}</Alert>}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input data-agent-target="garant-amount" label="Montant garanti (TND)" showLabel type="number" min="100" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} error={errors.amount} required />
                <Select data-agent-target="garant-duration" label="Durée" options={['12', '24', '36'].map((v) => ({ value: v, label: `${v} mois` }))} value={form.duration_months} onChange={(e) => setForm({ ...form, duration_months: e.target.value })} />
              </div>
              <Select label="Institution visée" options={institutions} placeholder="Pas encore choisie" value={form.institution_name} onChange={(e) => setForm({ ...form, institution_name: e.target.value })} />
              <Textarea data-agent-target="garant-message" label="Message" placeholder="Expliquez votre projet en quelques mots." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              <Button data-agent-target="garant-submit" data-agent-final type="submit" fullWidth disabled={busy}>{busy ? 'Envoi…' : 'Envoyer la demande'}</Button>
            </form>
          )}
          {!found && <p className="mt-4 text-xs text-ink-500">Démo : Ahmed Ben Ali, garant validé — 98 765 432.</p>}
        </Card>

        <Card>
          <CardHeader title="Mes demandes de garantie" />
          {list.loading && !list.data ? <Loading /> : list.data?.length ? (
            <ul className="divide-y divide-cream-200">
              {list.data.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar name={r.to} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-900">{r.to}</p>
                    <p className="text-xs text-ink-500">{formatTND(r.amount)} · {r.duration} · {formatDate(r.created_at)}</p>
                  </div>
                  <Badge variant={STATUS[r.status][0]}>{STATUS[r.status][1]}</Badge>
                  {r.status === 'pending' && <Button size="sm" variant="ghost" onClick={() => cancel(r.id)}>Annuler</Button>}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={ShieldCheck} title="Aucune demande">Pensez à une personne qui vous connaît bien et qui a un revenu stable.</EmptyState>
          )}
        </Card>
      </div>
    </>
  )
}
