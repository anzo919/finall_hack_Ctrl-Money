import { useState } from 'react'
import { BadgeCheck } from 'lucide-react'
import { cn } from '../../lib/cn'

const palette = ['bg-sun-200 text-sun-700', 'bg-leaf-200 text-forest-800', 'bg-cream-300 text-ink-700', 'bg-forest-600 text-white']

function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

/**
 * Round avatar with image, initials fallback and an optional verified tick.
 * `size` is the default in px; override responsively with a class, e.g. `max-sm:[--avatar:7rem]`.
 */
export function Avatar({ src, name, size = 48, verified = false, ring = false, className }) {
  const [failed, setFailed] = useState(false)
  const colour = palette[(name?.length ?? 0) % palette.length]
  const tick = Math.max(16, size * 0.28)

  return (
    <span className={cn('relative inline-block size-[var(--avatar,var(--avatar-default))] shrink-0', className)} style={{ '--avatar-default': `${size}px` }}>
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          onError={() => setFailed(true)}
          className={cn('size-full rounded-full object-cover', ring && 'ring-4 ring-white')}
        />
      ) : (
        <span
          role="img"
          aria-label={name}
          className={cn('grid size-full place-items-center rounded-full font-bold', colour, ring && 'ring-4 ring-white')}
          style={{ fontSize: 'calc(var(--avatar, var(--avatar-default)) * 0.36)' }}
        >
          {initials(name)}
        </span>
      )}
      {verified && (
        <span
          className="absolute right-0 bottom-0 grid place-items-center rounded-full bg-forest-600 text-white ring-2 ring-white"
          style={{ width: tick, height: tick }}
          title="Vérifié"
        >
          <BadgeCheck style={{ width: tick * 0.7, height: tick * 0.7 }} aria-label="Vérifié" />
        </span>
      )}
    </span>
  )
}
