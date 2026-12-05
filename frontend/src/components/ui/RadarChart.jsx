import { cn } from '../../lib/cn'

/**
 * Spider chart for the score breakdown.
 * axes = [{ label, value }] with value in 0..max.
 */
export function RadarChart({ axes, max = 100, size = 240, className }) {
  const pad = 30
  const gutter = 44 // extra horizontal room for side labels
  const cx = size / 2
  const cy = size / 2
  const r = size / 2 - pad
  const n = axes.length
  const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const point = (i, v) => [cx + Math.cos(angle(i)) * r * v, cy + Math.sin(angle(i)) * r * v]
  const rings = [0.25, 0.5, 0.75, 1]
  const shape = axes.map((a, i) => point(i, a.value / max).join(',')).join(' ')

  return (
    <figure className={cn('w-full', className)}>
      <svg viewBox={`${-gutter} 0 ${size + gutter * 2} ${size}`} className="h-auto w-full" role="img" aria-label="Répartition du score">
        {rings.map((k) => (
          <polygon
            key={k}
            points={axes.map((_, i) => point(i, k).join(',')).join(' ')}
            className="fill-none stroke-ink-200"
            strokeWidth={1}
          />
        ))}
        {axes.map((_, i) => {
          const [x, y] = point(i, 1)
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} className="stroke-ink-200" strokeWidth={1} />
        })}
        <polygon points={shape} className="fill-forest-500/30 stroke-forest-600" strokeWidth={2} strokeLinejoin="round" />
        {axes.map((a, i) => {
          const [x, y] = point(i, a.value / max)
          return <circle key={a.label} cx={x} cy={y} r={3.5} className="fill-forest-700" />
        })}
        {axes.map((a, i) => {
          const [x, y] = point(i, 1.2)
          const anchor = Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end'
          return (
            <text key={a.label} x={x} y={y} textAnchor={anchor} dominantBaseline="middle" className="fill-ink-500 text-[10px] font-medium">
              {a.label}
            </text>
          )
        })}
      </svg>
      <figcaption className="sr-only">{axes.map((a) => `${a.label} : ${a.value}/${max}`).join(', ')}</figcaption>
    </figure>
  )
}
