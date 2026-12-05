import { useState } from 'react'
import { FileSignature } from 'lucide-react'
import { Alert, Button, Card, CardHeader, Checkbox, useToast } from '../../components'
import api, { apiError } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { formatTND } from '../../lib/format'

/** Credit contracts the garant co-signs once the borrower accepted the offer ("signées par le client et/ou les garants"). */
export function ContractsToSign({ onSigned }) {
  const toast = useToast()
  const contracts = useApi('/credit/contracts/')
  const [read, setRead] = useState({})
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const todo = contracts.data?.filter((c) => !c.signed) ?? []
  if (!todo.length) return null

  const sign = async (c) => {
    setBusy(c.id)
    setError('')
    try {
      await api.post(`/credit/contracts/${c.id}/sign/`, { read_contract: true })
      toast(`Contrat signé pour ${c.borrower}.`)
      await contracts.reload()
      onSigned?.()
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-label="Contrats à signer" className="grid gap-5 md:grid-cols-2">
      {todo.map((c) => (
        <Card key={c.id} tone="sun">
          <CardHeader icon={FileSignature} title={`Contrat à signer · ${c.borrower}`} subtitle={`${c.institution} a accordé le crédit. Votre signature de garant est attendue.`} />
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[['Montant', formatTND(c.approved_amount)], ['Durée', `${c.approved_months} mois`], ['Mensualité', formatTND(c.monthly_installment)]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white/70 px-2 py-2.5"><dt className="text-[11px] text-ink-500">{k}</dt><dd className="text-sm font-bold text-ink-900">{v}</dd></div>
            ))}
          </dl>
          {c.conditions && <p className="mt-3 text-sm text-ink-700"><strong>Conditions :</strong> {c.conditions}</p>}
          <div className="mt-4 space-y-3">
            <Checkbox checked={!!read[c.id]} onChange={(e) => setRead({ ...read, [c.id]: e.target.checked })}
              label={`J’ai lu le contrat et je me porte garant du crédit accordé à ${c.borrower}.`} />
            {error && <Alert tone="error">{error}</Alert>}
            <Button fullWidth disabled={!read[c.id] || busy === c.id} onClick={() => sign(c)}>Signer en tant que garant</Button>
          </div>
        </Card>
      ))}
    </section>
  )
}
