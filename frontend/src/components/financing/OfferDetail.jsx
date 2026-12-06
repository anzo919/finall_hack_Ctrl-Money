import { ArrowRight, Banknote, CalendarRange, Lightbulb, Percent, Receipt } from 'lucide-react'
import { Button, Card } from '../ui'
import { InstitutionMark } from './Recommendations'
import { formatTND } from '../../lib/format'

/**
 * Full offer card with a visual on the left (photo or illustration)
 * and the "why this offer" explanation tied to the user's score.
 */
export function OfferDetail({ offer, score, activity, image, onApply, applyTarget }) {
  const rows = [
    { icon: Banknote, label: 'Montant', value: `Jusqu’à ${formatTND(offer.maxAmount)}` },
    { icon: CalendarRange, label: 'Durée', value: offer.duration },
    { icon: Percent, label: 'Taux d’intérêt', value: offer.rate },
    { icon: Receipt, label: 'Frais', value: offer.fees },
  ]
  return (
    <Card padded={false} className="grid sm:grid-cols-[minmax(0,14rem)_1fr]">
      <div className="relative min-h-44 bg-gradient-to-br from-sun-300 to-sun-500">
        {image ? (
          <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <span className="grid size-24 place-items-center rounded-full bg-white/30 text-3xl font-extrabold text-forest-900">
              {offer.initials}
            </span>
          </div>
        )}
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-ink-900">{offer.institution}</h3>
            <p className="text-sm text-ink-500">{offer.product}</p>
          </div>
          <InstitutionMark initials={offer.initials} />
        </div>
        <p className="mt-4 mb-2 text-sm font-bold text-ink-900">Détails de l’offre</p>
        <dl className="space-y-2">
          {rows.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-2.5 text-sm">
              <Icon className="size-4 shrink-0 text-sun-600" aria-hidden />
              <dt className="w-28 shrink-0 text-ink-500">{label} :</dt>
              <dd className="font-semibold text-ink-900">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 rounded-2xl bg-leaf-50 p-3.5 text-sm">
          <p className="flex items-center gap-2 font-bold text-forest-800">
            <Lightbulb className="size-4" aria-hidden /> Pourquoi cette offre ?
          </p>
          <p className="mt-1 text-ink-700">
            Elle correspond parfaitement à votre profil (score : {score}/100) et à votre activité
            {activity ? ` (${activity.toLowerCase()})` : ''}.
          </p>
        </div>
        <Button fullWidth className="mt-5" rightIcon={ArrowRight} onClick={() => onApply?.(offer)} data-agent-target={applyTarget}>
          Demander ce financement
        </Button>
      </div>
    </Card>
  )
}
