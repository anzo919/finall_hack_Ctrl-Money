import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Alert, Button, CheckItem, Card, CardHeader, ScoreRing } from '../ui'
import { RobotIllustration } from '../illustrations'

/** Steps of the analysis job and the progress at which each one is over (backend documents/handlers.py). */
const defaultSteps = [
  { label: 'Lecture de chaque pièce par l’IA', until: 70 },
  { label: 'Classement des pièces', until: 72 },
  { label: 'Calculs et recoupements entre pièces', until: 95 },
  { label: 'Informations prêtes à confirmer', until: 100 },
]

/** Counts smoothly towards `target` instead of jumping between two polls. */
function useCountUp(target) {
  const [shown, setShown] = useState(target)
  const current = useRef(target)
  useEffect(() => {
    let frame
    const step = () => {
      const gap = target - current.current
      if (Math.abs(gap) < 0.5) {
        current.current = target
        setShown(target)
        return
      }
      current.current += gap > 0 ? Math.max(0.4, gap * 0.08) : gap
      setShown(Math.round(current.current))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return shown
}

/**
 * AI analysis status. `progress` 0..100 and `stage` come from the job: the pieces actually read,
 * then each reasoning step (e.g. « Pièce lue 3 sur 5 : steg.jpg », « Recoupements entre pièces »).
 */
export function AnalysisProgress({ progress = 75, stage, steps = defaultSteps, failed = false, error, onRetry, engine }) {
  const shown = useCountUp(progress)
  const current = steps.findIndex((s) => progress < s.until)
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={failed ? 'Analyse interrompue' : progress >= 100 ? 'Analyse terminée' : 'Analyse en cours…'}
        subtitle="Notre IA lit chacune de vos pièces, puis le calcul recoupe les informations entre elles."
        aside={<RobotIllustration className="w-16 sm:w-20" />}
      />
      <div className="my-2 flex justify-center" aria-live="polite">
        <ScoreRing value={shown} suffix="%" size={132} stroke={12} label={`Analyse à ${progress} %`} />
      </div>
      {stage && !failed && progress < 100 && (
        <p className="mt-1 flex min-h-5 items-center justify-center gap-1.5 text-center text-sm font-medium text-forest-700" aria-live="polite">
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
          <span className="truncate">{stage}</span>
        </p>
      )}
      {stage && !failed && progress >= 100 && stage.includes('non lue') && (
        <p className="mt-2 rounded-xl bg-sun-50 px-3 py-2 text-center text-sm text-sun-700">{stage.replace('Analyse terminée · ', '')}. Renvoyez-la pour compléter la carte.</p>
      )}
      <ul className="mt-5 space-y-3">
        {steps.map((s, i) => (
          <CheckItem key={s.label} done={progress >= s.until} className={i === current && !failed ? 'font-semibold text-ink-900' : undefined}>
            {s.label}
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
