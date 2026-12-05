import { BarChart3, CalendarCheck2, HandCoins, ShieldCheck, TrendingUp } from 'lucide-react'
import { Badge, Card, CardHeader } from '../ui'

const icons = { income: CalendarCheck2, stability: TrendingUp, commitments: ShieldCheck, capacity: HandCoins }

/** Key financial facts as a label/value list. items = [{ id, label, value, highlight? }] */
export function FinancialInfoCard({ items, title = 'Informations Financières' }) {
  return (
    <Card>
      <CardHeader icon={BarChart3} title={title} />
      <dl className="divide-y divide-cream-200">
        {items.map((it) => {
          const Icon = icons[it.id] ?? BarChart3
          return (
            <div key={it.id} className="flex items-center gap-3 py-3 text-sm">
              <Icon className="size-5 shrink-0 text-forest-700" aria-hidden />
              <dt className="flex-1 text-ink-700">{it.label}</dt>
              <dd className="text-right font-semibold text-ink-900">{it.highlight ? <Badge size="md">{it.value}</Badge> : it.value}</dd>
            </div>
          )
        })}
      </dl>
    </Card>
  )
}
