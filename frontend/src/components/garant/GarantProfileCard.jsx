import { Briefcase, Building2, Check, CircleCheck, Mail, MapPin, Phone } from 'lucide-react'
import { Avatar, Badge, Card } from '../ui'

const statusCopy = {
  active: {
    title: 'Garant Actif',
    text: 'Vous pouvez maintenant vous porter garant pour une demande de financement.',
    badge: 'Garant Validé',
  },
  pending: { title: 'En validation', text: 'Nos équipes vérifient vos documents. Vous serez notifié sous 48 h.', badge: 'En attente' },
}

/** Identity of a garant + a status panel (active / pending). */
export function GarantProfileCard({ garant, status = 'active' }) {
  const copy = statusCopy[status]
  const rows = [
    { icon: Briefcase, label: 'Fonction', value: garant.role },
    { icon: Building2, label: 'Entreprise', value: garant.company },
    { icon: Mail, label: 'E-mail', value: garant.email, href: `mailto:${garant.email}` },
    { icon: Phone, label: 'Téléphone', value: garant.phone, href: `tel:${garant.phone.replace(/\s/g, '')}` },
    { icon: MapPin, label: 'Adresse', value: garant.address },
  ]

  return (
    <Card className="grid gap-6 lg:grid-cols-[1fr_minmax(0,19rem)]">
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:text-start">
        <Avatar src={garant.avatar} name={garant.name} size={152} verified={status === 'active'} className="max-sm:[--avatar:7rem]" />
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight text-ink-900">{garant.name}</h2>
          <Badge size="md" variant={status === 'active' ? 'success' : 'sun'} icon={CircleCheck} className="mt-2">
            {copy.badge}
          </Badge>
          <dl className="mt-4 space-y-2 text-start text-sm">
            {rows.map(({ icon: Icon, label, value, href }) => (
              <div key={label} className="flex items-start gap-3">
                <Icon className="mt-0.5 size-4 shrink-0 text-ink-700" aria-hidden />
                <dt className="shrink-0 text-ink-700">{label} :</dt>
                <dd className="min-w-0 font-medium break-words text-ink-900">
                  {href ? (
                    <a href={href} className="hover:text-forest-700 hover:underline">
                      {value}
                    </a>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="flex flex-col items-center justify-center rounded-2xl bg-leaf-100 p-6 text-center" role="status">
        <p className="font-bold text-ink-900">Statut de Garantie</p>
        <span
          className={
            'mt-4 grid size-16 place-items-center rounded-full text-white ' + (status === 'active' ? 'bg-forest-600' : 'bg-sun-500')
          }
        >
          <Check className="size-9" strokeWidth={3} aria-hidden />
        </span>
        <p className="mt-3 text-2xl font-extrabold text-forest-800">{copy.title}</p>
        <p className="mt-2 text-sm text-ink-700">{copy.text}</p>
      </div>
    </Card>
  )
}
