import { ProgressBar } from '../ui'

/** Points earned per score source (Kashy, bank, AI docs, social trust…). */
export function ScoreBreakdown({ sources }) {
  return (
    <ul className="space-y-4">
      {sources.map((s) => (
        <li key={s.id}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-ink-700">{s.label}</span>
            <span className="font-bold text-forest-800 tabular-nums">
              {s.points}
              <span className="font-normal text-ink-400">/{s.max}</span>
            </span>
          </div>
          <ProgressBar value={s.points} max={s.max} tone="forest" label={s.label} className="h-2" />
        </li>
      ))}
    </ul>
  )
}
