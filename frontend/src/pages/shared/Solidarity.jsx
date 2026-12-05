import { useState } from 'react'
import { Alert, Button, Card, CardHeader, Checkbox, Input, Loading, Modal, SolidarityPoolCard, useToast } from '../../components'
import api, { fieldErrors } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { formatTND } from '../../lib/format'

export function DonateModal({ pool, open, onClose, onDone }) {
  const [amount, setAmount] = useState('50')
  const [anonymous, setAnonymous] = useState(false)
  const [errors, setErrors] = useState({})
  const submit = async () => {
    try {
      const { data } = await api.post(`/solidarity/pools/${pool.id}/donate/`, { amount, anonymous })
      onDone(data)
    } catch (e) {
      setErrors(fieldErrors(e))
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={`Donner au fonds ${pool.region}`}
      footer={<><Button variant="ghost" onClick={onClose}>Annuler</Button><Button onClick={submit}>Donner {amount ? formatTND(amount) : ''}</Button></>}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {[20, 50, 100, 500].map((v) => (
            <Button key={v} size="sm" variant={String(v) === amount ? 'secondary' : 'outline'} onClick={() => setAmount(String(v))}>{formatTND(v)}</Button>
          ))}
        </div>
        <Input label="Montant (TND)" showLabel type="number" min="5" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} />
        <Checkbox checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} label="Rester anonyme" />
        <p className="text-xs text-ink-500">Le paiement est confirmé dans votre application Kashy. 100 % du don va aux projets de la région.</p>
      </div>
    </Modal>
  )
}

export function Solidarity() {
  const toast = useToast()
  const pool = useApi('/solidarity/pools/current/')
  const [open, setOpen] = useState(false)
  if (!pool.data) return pool.error ? <Alert tone="error">{pool.error}</Alert> : <Loading />
  const p = pool.data

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Fonds de solidarité</h1>
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <SolidarityPoolCard pool={p} onDonate={() => setOpen(true)} />
        <div className="space-y-5">
          <Card tone="leaf">
            <p className="font-bold text-ink-900">Comment les projets sont choisis</p>
            <p className="mt-1 text-sm text-ink-700">À la fin du mois, l’association de la région finance les demandes classées par urgence (40 %), impact local (35 %) et score de confiance (25 %).</p>
          </Card>
          <Card>
            <CardHeader title="Derniers dons" />
            <ul className="space-y-1.5 text-sm">
              {p.recent_donations.map((d, i) => (
                <li key={i} className="flex justify-between rounded-xl bg-cream-50 px-3 py-2"><span>{d.name}</span><strong>{formatTND(d.amount)}</strong></li>
              ))}
            </ul>
          </Card>
          {p.funded.length > 0 && (
            <Card>
              <CardHeader title="Projets financés ce mois-ci" />
              <ul className="space-y-1.5 text-sm">
                {p.funded.map((d) => <li key={d.rank} className="flex justify-between gap-3 rounded-xl bg-leaf-50 px-3 py-2"><span>{d.project}</span><strong className="whitespace-nowrap">{formatTND(d.amount)}</strong></li>)}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <DonateModal key={String(open)} pool={p} open={open} onClose={() => setOpen(false)} onDone={(data) => { pool.setData(data); setOpen(false); toast('Merci pour votre don !') }} />
    </>
  )
}
