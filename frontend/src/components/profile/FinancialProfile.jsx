import { Badge, Card, CardHeader, CheckItem, RadarChart, Tabs } from '../ui'
import { ScoreBreakdown } from './ScoreBreakdown'
import { ScoreChecklist } from './ScoreChecklist'

const levelOf = (s) => (s >= 80 ? 'Excellent' : s >= 60 ? 'Bon' : s >= 40 ? 'Moyen' : 'À construire')

/** Tabbed financial profile: summary (score + strengths + radar), source details, and how to improve. */
export function FinancialProfile({ score, level, strengths, axes, sources, actions = [], onSelectAction }) {
  const summary = (
    <div className="grid items-center gap-4 md:grid-cols-[1fr_minmax(0,15rem)]">
      <div>
        <div className="rounded-2xl bg-leaf-50 p-4">
          <p className="text-sm font-semibold text-ink-700">Score de confiance</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <p className="text-4xl font-extrabold text-forest-800">
              {score}
              <span className="text-lg font-medium text-ink-500">/100</span>
            </p>
            <Badge variant="sun">{level ?? levelOf(score)}</Badge>
          </div>
        </div>
        <p className="mt-5 mb-2.5 text-sm font-bold text-ink-900">Points forts</p>
        {strengths.length === 0 && <p className="text-sm text-ink-500">Complétez votre profil pour faire apparaître vos points forts.</p>}
        <ul className="space-y-2">
          {strengths.map((s) => (
            <CheckItem key={s}>{s}</CheckItem>
          ))}
        </ul>
      </div>
      <RadarChart axes={axes} className="mx-auto max-w-60" />
    </div>
  )

  return (
    <Card>
      <CardHeader title="Votre profil financier" subtitle="Une vue complète de votre situation" />
      <Tabs
        tabs={[
          { id: 'summary', label: 'Résumé', content: summary },
          { id: 'details', label: 'Détails', content: <ScoreBreakdown sources={sources} /> },
          { id: 'score', label: 'Score', content: <ScoreChecklist items={actions} embedded onSelect={onSelectAction} /> },
        ]}
      />
    </Card>
  )
}
