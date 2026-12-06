import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, FilePlus2, SkipForward } from 'lucide-react'
import {
  ActivityGraph, Alert, AnalysisProgress, Button, Card, DocumentUpload, FactsReview, IdentityVerification, Loading, Textarea, WizardStepper, useToast,
} from '../../components'
import api, { apiError } from '../../lib/api'
import { useAnalysis } from './useAnalysis'
import { BankSection } from './BankSection'

/** First visit only. Every step can be skipped: each one has its own section in « Mon profil » afterwards. */
const STEPS = [
  { id: 1, name: 'Identité' },
  { id: 2, name: 'Banque' },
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
  const [project, setProject] = useState(null)

  const p = a.profile.data
  if (!p || a.docs.loading && !a.docs.data) return <Loading />

  const done = [
    p.identity_status === 'verified' && 1,
    p.bank_status === 'verified' && 2,
    a.started && 3,
    a.job?.state === 'SUCCEEDED' && 4,
  ].filter(Boolean)
  const firstOpen = STEPS.find((x) => !done.includes(x.id))?.id ?? 4
  const current = Math.min(Number(params.get('step')) || firstOpen, 4)
  const go = (step) => setParams({ step: String(step) })
  const finish = () => navigate('/app/profile')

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

  const sendDocs = async (payload) => {
    const batch = await a.upload(payload, project ?? p.project_description)
    if (batch) go(4)
    return batch
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Construisons votre profil</h1>
        <p className="mt-1 text-sm text-ink-700">Quatre étapes, quelques minutes. Chacune peut être passée et reprise plus tard depuis Mon profil.</p>
      </div>
      <WizardStepper steps={STEPS} currentStep={current} doneSteps={done} onSelect={go} />
      {(error || a.error) && <Alert tone="error">{error || a.error}</Alert>}

      <div className="mx-auto max-w-2xl space-y-5">
        {current === 1 && <IdentityVerification onValidate={sendIdentity} loading={busy} verified={p.identity_status === 'verified'} />}

        {current === 2 && (
          <BankSection
            profile={p}
            onChange={a.profile.reload}
            footer={
              <button type="button" onClick={() => go(3)} className="mx-auto mt-4 block cursor-pointer text-center text-xs">
                <span className="font-semibold text-ink-900 underline underline-offset-2">Je n’ai pas de compte bancaire</span>
                <span className="mt-0.5 flex items-center justify-center gap-1 text-sun-700">
                  Ajoutez vos documents, notre IA s’en charge <ArrowRight className="size-3" aria-hidden />
                </span>
              </button>
            }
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

        {current === 4 && !a.started && (
          <Card tone="sun">
            <p className="font-bold text-ink-900">Pas encore de documents analysés</p>
            <p className="mt-1 text-sm text-ink-700">Ajoutez quelques factures, un cahier de ventes ou une facture STEG : l’IA dessine votre carte d’activité.</p>
            <Button className="mt-4" size="sm" leftIcon={FilePlus2} onClick={() => go(3)}>Ajouter mes documents</Button>
          </Card>
        )}

        {current === 4 && a.started && (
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
            {a.job?.state === 'SUCCEEDED' && a.profile.data?.activity_map?.has_evidence && (
              <ActivityGraph data={a.profile.data.activity_map} onDecide={a.decide} onAddDocuments={() => go(3)} />
            )}
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" leftIcon={ArrowLeft} disabled={current === 1} onClick={() => go(current - 1)}>Retour</Button>
          {current < 4 ? (
            done.includes(current) ? (
              <Button variant="secondary" rightIcon={ArrowRight} onClick={() => go(current + 1)}>Continuer</Button>
            ) : (
              <Button variant="ghost" rightIcon={SkipForward} onClick={() => go(current + 1)}>Passer cette étape</Button>
            )
          ) : (
            <Button rightIcon={ArrowRight} disabled={a.analysing} onClick={finish}>Voir mon profil</Button>
          )}
        </div>
      </div>
    </>
  )
}
