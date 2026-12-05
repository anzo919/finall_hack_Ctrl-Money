import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import {
  ActivityGraph, Alert, AnalysisProgress, Button, ConnectAccounts, DocumentUpload, FactsReview, IdentityVerification, Loading,
  Modal, Select, Textarea, WizardStepper, useToast,
} from '../../components'
import api, { apiError } from '../../lib/api'
import { useJobPoll } from '../../hooks/useJobPoll'
import { useAnalysis } from './useAnalysis'

const STEPS = [
  { id: 1, name: 'Identité' },
  { id: 2, name: 'Comptes' },
  { id: 3, name: 'Documents' },
  { id: 4, name: 'Analyse' },
]

export function Onboarding() {
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const a = useAnalysis({ onAnalysed: () => toast('Analyse terminée : vérifiez les informations extraites.') })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [bankOpen, setBankOpen] = useState(false)
  const [bank, setBank] = useState('')
  const [bankPolling, setBankPolling] = useState(false)
  const [project, setProject] = useState(null)

  useJobPoll(bankPolling ? '/profile/bank/verify/' : null, {
    onDone: async (j) => {
      setBankPolling(false)
      await a.profile.reload()
      toast(j.state === 'SUCCEEDED' ? 'Rapport bancaire reçu et vérifié.' : 'La vérification bancaire a échoué.', j.state === 'SUCCEEDED' ? 'success' : 'error')
    },
  })

  const p = a.profile.data
  if (!p || a.docs.loading && !a.docs.data) return <Loading />

  const reached = a.latest ? 4 : p.kashy_status === 'linked' || p.bank_status !== 'none' ? 3 : p.identity_status === 'verified' ? 2 : 1
  const current = Math.min(Number(params.get('step')) || reached, 4)
  const go = (step) => setParams({ step: String(step) })

  const run = async (fn, success) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      if (success) toast(success)
      return true
    } catch (e) {
      setError(apiError(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  const sendIdentity = ([first, second]) =>
    run(async () => {
      const form = new FormData()
      form.append('id_photo', first)
      form.append('id_photo_2', second)
      await api.post('/profile/identity/', form)
      await a.profile.reload()
      go(2)
    }, 'Identité vérifiée.')

  const linkKashy = () => run(async () => {
    await api.post('/profile/kashy/connect/', {})
    await a.profile.reload()
  }, 'Portefeuille Kashy connecté.')

  const verifyBank = () => run(async () => {
    await api.post('/profile/bank/verify/', { bank_name: bank })
    setBankOpen(false)
    await a.profile.reload()
    setBankPolling(true)
  }, 'Demande envoyée à votre banque.')

  const sendDocs = async (payload) => {
    const batch = await a.upload(payload, project ?? p.project_description)
    if (batch) go(4)
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Construisons votre profil</h1>
        <p className="mt-1 text-sm text-ink-700">Quatre étapes, quelques minutes. Vous pouvez revenir à tout moment.</p>
      </div>
      <WizardStepper steps={STEPS} currentStep={current} reachedStep={reached} onSelect={go} />
      {(error || a.error) && <Alert tone="error">{error || a.error}</Alert>}

      <div className="mx-auto max-w-2xl space-y-5">
        {current === 1 && <IdentityVerification onValidate={sendIdentity} loading={busy} verified={p.identity_status === 'verified'} />}

        {current === 2 && (
          <ConnectAccounts
            kashyConnected={p.kashy_status === 'linked'}
            bankConnected={p.bank_status === 'verified'}
            bankPending={p.bank_status === 'pending' || bankPolling}
            onConnectKashy={linkKashy}
            onConnectBank={() => setBankOpen(true)}
            onNoBank={() => go(3)}
          />
        )}

        {current === 3 && (
          <DocumentUpload onSubmit={sendDocs} loading={a.uploading}>
            <Textarea
              className="mb-4"
              label="Votre projet en une phrase"
              placeholder="Ex. Acheter un deuxième métier à tisser pour livrer deux boutiques de plus."
              value={project ?? p.project_description}
              onChange={(e) => setProject(e.target.value)}
              hint="Ce que le crédit va changer. Il apparaît dans votre dossier."
            />
          </DocumentUpload>
        )}

        {current === 4 && (
          <>
            <AnalysisProgress
              progress={a.job?.progress ?? 0}
              stage={a.job?.stage}
              failed={a.job?.state === 'FAILED'}
              error={a.job?.error}
              onRetry={a.job?.can_retry ? a.retry : undefined}
              engine={a.latest?.engine}
            />
            {a.job?.state === 'SUCCEEDED' && a.facts.data && <FactsReview facts={a.facts.data} onDecide={a.decide} />}
            {a.job?.state === 'SUCCEEDED' && a.profile.data?.activity_map?.has_evidence && <ActivityGraph data={a.profile.data.activity_map} onDecide={a.decide} />}
          </>
        )}

        <div className="flex justify-between gap-3">
          <Button variant="ghost" leftIcon={ArrowLeft} disabled={current === 1} onClick={() => go(current - 1)}>Retour</Button>
          {current < 4 ? (
            <Button variant="secondary" rightIcon={ArrowRight} disabled={current >= reached && current !== 2} onClick={() => go(current + 1)}>
              Continuer
            </Button>
          ) : (
            <Button rightIcon={ArrowRight} disabled={a.analysing} onClick={() => navigate('/app')}>Voir mon score</Button>
          )}
        </div>
      </div>

      <Modal
        open={bankOpen}
        onClose={() => setBankOpen(false)}
        title="Vérifier mon compte bancaire"
        footer={
          <>
            <Button variant="ghost" onClick={() => setBankOpen(false)}>Annuler</Button>
            <Button variant="secondary" disabled={!bank || busy} onClick={verifyBank}>Envoyer la demande</Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-ink-700">
          Nous contactons votre banque avec votre autorisation. Elle nous transmet un rapport (ancienneté, régularité des revenus, incidents), jamais vos codes.
        </p>
        <Select label="Votre banque" options={p.banks} placeholder="Choisir…" value={bank} onChange={(e) => setBank(e.target.value)} />
      </Modal>
    </>
  )
}
