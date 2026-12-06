import { Check } from 'lucide-react'
import { cn } from '../../lib/cn'

/**
 * Horizontal step indicator — same API as the Optiflows claim WizardStepper, in the Tamweel+ style.
 *
 * steps        — [{ id, name }] in display order
 * currentStep  — id of the step being shown
 * reachedStep  — highest id the user has reached (steps up to it are clickable)
 * onSelect     — called with step.id when a reached step is clicked
 * doneSteps    — optional ids of finished steps. When given, steps can be skipped: every step opens,
 *                and only the listed ones show a check (a skipped step stays unchecked).
 */
export function WizardStepper({ steps, currentStep, reachedStep, onSelect, doneSteps, className }) {
  return (
    <nav aria-label="Étapes" className={cn('overflow-x-auto rounded-[var(--radius-card)] border border-cream-200 bg-white/90 px-3 py-3 shadow-card', className)}>
      <ol className="mx-auto flex min-w-max items-center justify-center">
        {steps.map((step, i) => {
          const current = step.id === currentStep
          const reached = doneSteps ? true : step.id <= reachedStep
          const done = doneSteps ? !current && doneSteps.includes(step.id) : reached && !current && step.id < reachedStep
          const canOpen = reached && !current
          return (
            <li key={step.id} className="flex items-center">
              <button
                type="button"
                disabled={!canOpen}
                onClick={() => onSelect?.(step.id)}
                aria-current={current ? 'step' : undefined}
                className={cn('flex flex-col items-center gap-1.5 rounded-xl px-2 py-1 transition', canOpen ? 'cursor-pointer hover:bg-cream-100' : 'cursor-default')}
              >
                <span
                  className={cn(
                    'grid size-9 place-items-center rounded-full text-sm font-bold transition',
                    current && 'bg-sun-400 text-forest-900 ring-4 ring-sun-100',
                    done && 'bg-forest-600 text-white',
                    !current && !done && 'border-2 border-ink-200 bg-white text-ink-400',
                  )}
                >
                  {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
                </span>
                <span className={cn('text-xs font-semibold whitespace-nowrap sm:text-sm', current ? 'text-forest-800' : reached ? 'text-ink-700' : 'text-ink-400')}>
                  {step.name}
                </span>
              </button>
              {i < steps.length - 1 && (
                <span aria-hidden className={cn('mx-1 mb-6 h-0.5 w-6 rounded-full sm:w-12', (doneSteps ? doneSteps.includes(step.id) : step.id < reachedStep) ? 'bg-forest-600' : 'bg-ink-200')} />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
