import { useState } from 'react'
import { Building2, Check } from 'lucide-react'
import { Alert, Badge, Button, Card, CardHeader, Select, useToast } from '../../components'
import api, { apiError } from '../../lib/api'
import { useJobPoll } from '../../hooks/useJobPoll'

/**
 * Link and verify a bank account. The bank sends a report (age, income regularity, incidents), never codes.
 * Used by the onboarding step and by the « Compte bancaire » section of the profile.
 */
export function BankSection({ profile, onChange, footer, points }) {
  const toast = useToast()
  const [bank, setBank] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [polling, setPolling] = useState(false)

  useJobPoll(polling ? '/profile/bank/verify/' : null, {
    onDone: async (j) => {
      setPolling(false)
      await onChange()
      toast(j.state === 'SUCCEEDED' ? 'Rapport bancaire reçu et vérifié.' : 'La vérification bancaire a échoué.', j.state === 'SUCCEEDED' ? 'success' : 'error')
    },
  })

  const verify = async () => {
    setBusy(true)
    setError('')
    try {
      await api.post('/profile/bank/verify/', { bank_name: bank })
      await onChange()
      setPolling(true)
      toast('Demande envoyée à votre banque.')
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  const status = polling ? 'pending' : profile.bank_status
  const r = profile.bank_report || {}

  return (
    <Card>
      <CardHeader
        icon={Building2}
        title="Compte bancaire"
        subtitle="Nous contactons votre banque avec votre autorisation. Elle nous transmet un rapport, jamais vos codes."
        aside={status === 'verified' ? <Badge icon={Check} size="md">Vérifié</Badge> : points ? <Badge variant="sun" size="md">+{points} pts</Badge> : null}
      />
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      {status === 'verified' ? (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-leaf-50 p-3"><dt className="text-xs text-ink-500">Banque</dt><dd className="font-bold text-ink-900">{profile.bank_name}</dd></div>
          <div className="rounded-xl bg-leaf-50 p-3"><dt className="text-xs text-ink-500">Ancienneté</dt><dd className="font-bold text-ink-900">{r.account_age_months ?? '—'} mois</dd></div>
          <div className="rounded-xl bg-leaf-50 p-3"><dt className="text-xs text-ink-500">Revenus réguliers</dt><dd className="font-bold text-ink-900">{r.regular_income ? 'Oui' : 'Non'}</dd></div>
          <div className="rounded-xl bg-leaf-50 p-3"><dt className="text-xs text-ink-500">Incidents (12 mois)</dt><dd className="font-bold text-ink-900">{r.incidents_12m ?? 0}</dd></div>
        </dl>
      ) : status === 'pending' ? (
        <Alert tone="info">Votre banque prépare le rapport ({profile.bank_name}). Cela prend quelques instants.</Alert>
      ) : (
        <div className="space-y-3">
          {status === 'failed' && <Alert tone="error">La dernière vérification n’a pas abouti. Vous pouvez réessayer.</Alert>}
          <Select data-agent-target="bank-select" label="Votre banque" options={profile.banks} placeholder="Choisir…" value={bank} onChange={(e) => setBank(e.target.value)} />
          <Button data-agent-target="bank-verify" data-agent-final variant="secondary" fullWidth disabled={!bank || busy} onClick={verify}>{busy ? 'Envoi…' : 'Vérifier mon compte'}</Button>
        </div>
      )}
      {footer}
    </Card>
  )
}
