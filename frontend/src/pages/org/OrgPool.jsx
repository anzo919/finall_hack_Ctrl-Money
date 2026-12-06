import { useState } from 'react'
import { HandHeart, Scale } from 'lucide-react'
import { Alert, Badge, Button, Card, CardHeader, KashyWalletCard, Loading, Modal, SolidarityPoolCard, useToast } from '../../components'
import api, { apiError } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { formatTND } from '../../lib/format'
import { DonateModal } from '../shared/Solidarity'

export function OrgPool() {
  const toast = useToast()
  const pool = useApi('/solidarity/pools/current/')
  const wallet = useApi('/wallet/')
  const [confirm, setConfirm] = useState(false)
  const [donate, setDonate] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!pool.data) return pool.error ? <Alert tone="error">{pool.error}</Alert> : <Loading />
  const p = pool.data
  const available = p.collected - p.allocated

  const allocate = async () => {
    setBusy(true)
    try {
      const { data } = await api.post(`/solidarity/pools/${p.id}/allocate/`)
      pool.setData(data)
      toast(data.funded_now ? `${data.funded_now} projet(s) financé(s) et versé(s) sur Kashy.` : 'Aucune demande ne rentre dans le solde disponible.')
    } catch (e) {
      toast(apiError(e), 'error')
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Fonds solidaire · {p.region}</h1>
        <p className="mt-1 text-sm text-ink-700">{p.month} · solde disponible <strong>{formatTND(available)}</strong></p>
      </div>
      {wallet.data?.status === 'linked' && <KashyWalletCard wallet={wallet.data} limit={3} className="lg:max-w-xl" />}
      <div className="grid gap-5 lg:grid-cols-2">
        <SolidarityPoolCard
          pool={p}
          onDonate={() => setDonate(true)}
          actions={<Button variant="secondary" fullWidth className="mt-5" leftIcon={Scale} disabled={!p.candidates.length} onClick={() => setConfirm(true)}>Lancer l’attribution du mois</Button>}
        />
        <Card>
          <CardHeader icon={HandHeart} title="Classement des demandes" subtitle="Urgence 40 % · impact local 35 % · score 25 %" />
          {p.candidates.length === 0 ? <p className="text-sm text-ink-500">Aucune demande en attente.</p> : (
            <ol className="space-y-2">
              {p.candidates.map((c, i) => {
                const fits = c.amount <= available
                return (
                  <li key={c.id} className="flex items-center gap-3 rounded-xl bg-cream-50 px-3 py-2.5 text-sm">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-forest-700 text-xs font-bold text-white">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.project}</span>
                      <span className="block text-xs text-ink-500">{c.name} · urgence {c.urgency.toLowerCase()} · impact {c.impact.toLowerCase()} · priorité {Math.round(c.priority * 100)}</span>
                    </span>
                    <span className="text-end">
                      <span className="block font-semibold whitespace-nowrap">{formatTND(c.amount)}</span>
                      {!fits && <Badge variant="neutral">Solde insuffisant</Badge>}
                    </span>
                  </li>
                )
              })}
            </ol>
          )}
          {p.funded.length > 0 && (
            <>
              <p className="mt-5 mb-2 text-sm font-bold text-ink-900">Financés ce mois-ci</p>
              <ul className="space-y-1.5 text-sm">
                {p.funded.map((d) => <li key={d.rank} className="flex justify-between gap-3 rounded-xl bg-leaf-50 px-3 py-2"><span>{d.name} — {d.project}</span><strong className="whitespace-nowrap">{formatTND(d.amount)}</strong></li>)}
              </ul>
            </>
          )}
        </Card>
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Attribuer le fonds du mois ?"
        footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Annuler</Button><Button variant="secondary" disabled={busy} onClick={allocate}>{busy ? 'Attribution…' : 'Confirmer et verser'}</Button></>}>
        <p className="text-sm text-ink-700">Les demandes sont financées dans l’ordre du classement tant que le solde ({formatTND(available)}) le permet. Les fonds sont versés immédiatement sur les portefeuilles Kashy. Cette action ne peut pas être annulée.</p>
      </Modal>
      <DonateModal key={String(donate)} pool={p} open={donate} onClose={() => setDonate(false)} onDone={(data) => { pool.setData(data); setDonate(false); toast('Don enregistré.') }} />
    </>
  )
}
