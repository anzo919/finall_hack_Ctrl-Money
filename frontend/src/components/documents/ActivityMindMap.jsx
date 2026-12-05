import { Network } from 'lucide-react'
import { Card, CardHeader } from '../ui'
import { cn } from '../../lib/cn'

const tone = {
  sun: 'border-sun-300 bg-sun-50',
  leaf: 'border-leaf-300 bg-leaf-50',
  forest: 'border-forest-600/30 bg-white',
}
const dot = { sun: 'bg-sun-400', leaf: 'bg-leaf-300', forest: 'bg-forest-600' }

function Branch({ br, className }) {
  if (!br) return null
  return (
    <div className={cn('rounded-2xl border p-3.5', tone[br.tone], className)}>
      <p className="flex items-center gap-2 text-sm font-bold text-ink-900">
        <span className={cn('size-2.5 rounded-full', dot[br.tone])} />
        {br.label}
      </p>
      <ul className="mt-1.5 space-y-0.5 pl-4.5 text-sm text-ink-700">
        {br.items.map((it) => (
          <li key={it}>{it}</li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Mind map of the borrower's activity built by the AI from documents + voice notes.
 * Stacked list on mobile, radial 2×2 layout around the centre from `md` up.
 */
export function ActivityMindMap({ data, title = 'Carte de votre activité', subtitle = 'Générée par l’IA à partir de vos documents et notes vocales' }) {
  const [a, b, c, d] = data.branches

  return (
    <Card>
      <CardHeader icon={Network} title={title} subtitle={subtitle} />
      <div className="relative grid gap-3 md:grid-cols-[1fr_auto_1fr] md:grid-rows-2 md:items-center md:gap-x-10 md:gap-y-6">
        {/* connectors (md+) */}
        <svg
          className="pointer-events-none absolute inset-0 hidden size-full md:block"
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
          aria-hidden
        >
          {[
            [25, 25],
            [75, 25],
            [25, 75],
            [75, 75],
          ].map(([x, y]) => (
            <line
              key={`${x}${y}`}
              x1="50"
              y1="50"
              x2={x}
              y2={y}
              className="stroke-sun-300"
              strokeWidth="0.6"
              strokeDasharray="2 1.5"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <div className="order-first md:order-none md:col-start-2 md:row-span-2 md:row-start-1 md:self-center">
          <div className="relative z-10 mx-auto w-fit rounded-full bg-forest-700 px-5 py-3 text-center text-sm font-bold text-white shadow-lift">
            {data.center}
          </div>
        </div>
        <Branch br={a} className="relative z-10 md:col-start-1 md:row-start-1" />
        <Branch br={b} className="relative z-10 md:col-start-3 md:row-start-1" />
        <Branch br={c} className="relative z-10 md:col-start-1 md:row-start-2" />
        <Branch br={d} className="relative z-10 md:col-start-3 md:row-start-2" />
      </div>
    </Card>
  )
}
