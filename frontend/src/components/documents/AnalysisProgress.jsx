import { Alert, Button, CheckItem, Card, CardHeader, ScoreRing } from '../ui'
import { RobotIllustration } from '../illustrations'

const defaultSteps = ['Classification du document', 'Extraction des données', 'Vérification & validation']

/**
 * AI analysis status. `progress` 0..100; steps complete in thirds.
 */
export function AnalysisProgress({ progress = 75, steps = defaultSteps, failed = false, error, onRetry, engine }) {
  const doneCount = Math.min(steps.length, Math.floor((progress / 100) * steps.length + 0.75))
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={failed ? 'Analyse interrompue' : progress >= 100 ? 'Analyse terminée' : 'Analyse en cours…'}
        subtitle="Notre IA traite vos documents pour extraire les informations essentielles."
        aside={<RobotIllustration className="w-16 sm:w-20" />}
      />
      <div className="my-2 flex justify-center" aria-live="polite">
        <ScoreRing value={progress} suffix="%" size={132} stroke={12} label={`Analyse à ${progress} %`} />
      </div>
      <ul className="mt-5 space-y-3">
        {steps.map((s, i) => (
          <CheckItem key={s} done={i < doneCount}>
            {s}
          </CheckItem>
        ))}
      </ul>
      {failed && (
        <Alert tone="error" className="mt-5" action={onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Réessayer</Button>}>
          {error || 'L’analyse a échoué.'}
        </Alert>
      )}
      {engine && progress >= 100 && (
        <p className="mt-4 text-xs text-ink-400">Moteur : {engine === 'gemini' ? 'Gemini (IA)' : 'extracteur hors ligne (démo)'}</p>
      )}
    </Card>
  )
}
