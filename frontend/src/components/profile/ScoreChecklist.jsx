import { ArrowRight, Building2, FileText, ShieldCheck, Users, Wallet } from 'lucide-react'
import { Badge, Card, CardHeader, IconTile } from '../ui'

const icons = { bank: Building2, docs: FileText, garant: ShieldCheck, group: Users, kashy: Wallet }

/**
 * "Coach" list: each action shows the points it would add.
 * items = [{ id, icon, title, description, points, done }]
 */
export function ScoreChecklist({ items, onSelect, embedded = false }) {
  const list = (
    <ul className="space-y-2.5">
      {items.map((it) => {
        const Icon = icons[it.icon] ?? FileText
        return (
          <li key={it.id}>
            <button
              type="button"
              disabled={it.done}
              onClick={() => onSelect?.(it)}
              className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-cream-200 bg-white p-3 text-start transition hover:border-sun-300 hover:bg-sun-50 disabled:cursor-default disabled:opacity-60 disabled:hover:border-cream-200 disabled:hover:bg-white"
            >
              <IconTile icon={Icon} tone={it.done ? 'leaf' : 'sun'} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink-900">{it.title}</span>
                <span className="block text-xs text-ink-500">{it.description}</span>
              </span>
              {it.done ? (
                <Badge>Fait</Badge>
              ) : (
                <>
                  <Badge variant="sun">+{it.points} pts</Badge>
                  <ArrowRight
                    className="size-4 text-ink-400 transition group-hover:translate-x-0.5 group-hover:text-forest-700"
                    aria-hidden
                  />
                </>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
  if (embedded) return list
  return (
    <Card>
      <CardHeader title="Améliorez votre score" subtitle="Chaque étape renforce votre dossier auprès des institutions" />
      {list}
    </Card>
  )
}
