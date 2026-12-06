import { cn } from '../../lib/cn'

/**
 * Circular gauge for the trust score or analysis progress.
 * `theme="dark"` is for use on the forest-green sidebar/dashboard panel.
 */
export function ScoreRing({ value, max = 100, size = 120, stroke = 10, theme = 'light', suffix, label, className }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, value / max))
  const dark = theme === 'dark'

  return (
    <div className={cn('relative inline-grid place-items-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className={dark ? 'stroke-white/15' : 'stroke-leaf-100'}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className={cn('transition-[stroke-dashoffset] duration-1000 ease-out', dark ? 'stroke-sun-400' : 'stroke-forest-700')}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center" role="img" aria-label={label ?? `${value} sur ${max}`}>
        <div className="leading-none">
          <span className={cn('font-extrabold tracking-tight', dark ? 'text-white' : 'text-forest-800')} style={{ fontSize: size * 0.26 }}>
            {value}
            {suffix}
          </span>
          {!suffix && (
            <span className={cn('ms-0.5 font-medium', dark ? 'text-white/70' : 'text-ink-500')} style={{ fontSize: size * 0.11 }}>
              /{max}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
