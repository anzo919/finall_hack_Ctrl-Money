import { HandHeart, MapPin, Users } from 'lucide-react'
import { Badge, Button, Card, CardHeader, ProgressBar } from '../ui'
import { formatTND } from '../../lib/format'

/** Monthly regional donation pool ("bonnes œuvres") and the requests it will fund. */
export function SolidarityPoolCard({ pool, onDonate, actions }) {
  const pct = pool.goal ? Math.min(100, Math.round((pool.collected / pool.goal) * 100)) : 0
  return (
    <Card>
      <CardHeader
        icon={HandHeart}
        title="Fonds de solidarité"
        subtitle={`${pool.month} · Les dons financent les projets à plus fort impact local`}
        aside={
          <Badge variant="outline" icon={MapPin}>
            {pool.region}
          </Badge>
        }
      />
      <div className="rounded-2xl bg-gradient-to-br from-sun-100 to-sun-50 p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="text-2xl font-extrabold text-forest-900">{formatTND(pool.collected)}</p>
          <p className="text-sm text-ink-700">sur {formatTND(pool.goal)}</p>
        </div>
        <ProgressBar value={pct} className="mt-2 bg-white/80" label="Collecte du mois" />
        <div className="mt-2 flex justify-between text-xs text-ink-700">
          <span className="flex items-center gap-1">
            <Users className="size-3.5" aria-hidden /> {pool.donors} donateurs
          </span>
          <span>{pool.daysLeft} jours restants</span>
        </div>
      </div>

      <p className="mt-5 mb-2 text-sm font-bold text-ink-900">Projets prioritaires ce mois-ci</p>
      {pool.candidates.length === 0 && <p className="rounded-xl bg-cream-50 px-3 py-3 text-sm text-ink-500">Aucune demande en attente dans la région.</p>}
      <ol className="space-y-2">
        {pool.candidates.map((c, i) => (
          <li key={c.name} className="flex items-center gap-3 rounded-xl bg-cream-50 px-3 py-2.5 text-sm">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-forest-700 text-xs font-bold text-white">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-ink-900">{c.project}</span>
              <span className="block text-xs text-ink-500">
                {c.name} · Impact {c.impact.toLowerCase()} · Urgence {c.urgency.toLowerCase()}
              </span>
            </span>
            <span className="font-semibold whitespace-nowrap text-ink-900">{formatTND(c.amount)}</span>
          </li>
        ))}
      </ol>
      {actions}
      {onDonate && (
        <Button fullWidth className="mt-5" leftIcon={HandHeart} onClick={onDonate}>
          Faire un don
        </Button>
      )}
    </Card>
  )
}
