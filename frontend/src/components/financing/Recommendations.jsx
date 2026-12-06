import { ChevronRight, SlidersHorizontal } from 'lucide-react'
import { Badge, Button, Card, CardHeader } from '../ui'
import { formatTND } from '../../lib/format'

export function InstitutionMark({ initials, size = 'md' }) {
  return (
    <span
      className={
        'grid shrink-0 place-items-center rounded-full border border-cream-200 bg-cream-50 font-extrabold text-forest-700 ' +
        (size === 'lg' ? 'size-14 text-base' : 'size-11 text-sm')
      }
      aria-hidden
    >
      {initials}
    </span>
  )
}

/** Offers ranked for the user's profile. */
export function Recommendations({ offers, onSelect, onFilter, itemTarget }) {
  return (
    <Card>
      <CardHeader
        title="Nos recommandations"
        subtitle="Des offres adaptées à votre profil"
        aside={
          <Button variant="outline" size="icon" className="size-9" onClick={onFilter} aria-label="Filtrer les offres">
            <SlidersHorizontal className="size-4" />
          </Button>
        }
      />
      <ul className="-mx-2 divide-y divide-cream-200">
        {offers.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              onClick={() => onSelect?.(o)}
              data-agent-target={itemTarget?.(o)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-2 py-3.5 text-start transition hover:bg-cream-50"
            >
              <InstitutionMark initials={o.initials} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink-900">{o.institution}</span>
                  {o.recommended && <Badge variant="successSolid">Recommandé</Badge>}
                </span>
                <span className="block text-xs text-ink-500">{o.product}</span>
                <span className="block text-sm font-semibold text-ink-900">Jusqu’à {formatTND(o.maxAmount)}</span>
              </span>
              <span className="hidden items-center gap-1 text-xs font-semibold text-forest-700 sm:flex">
                Voir plus <ChevronRight className="size-4" aria-hidden />
              </span>
              <ChevronRight className="size-5 text-ink-400 sm:hidden" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
