import { Check, Eye, FileCheck2 } from 'lucide-react'
import { Badge, Button, Card, CardHeader } from '../ui'

function DocThumb() {
  return (
    <div className="grid h-24 w-20 shrink-0 place-items-start rounded-md border border-ink-200 bg-white p-2 shadow-card" aria-hidden>
      <div className="w-full space-y-1.5">
        <div className="h-1.5 w-1/2 rounded bg-forest-600/40" />
        {[90, 70, 85, 60, 80, 50].map((w, i) => (
          <div key={i} className="h-1 rounded bg-ink-200" style={{ width: `${w}%` }} />
        ))}
      </div>
    </div>
  )
}

/** Grid of verified supporting documents (garant or borrower). */
export function VerifiedDocuments({ documents, onView, title = 'Documents Vérifiés' }) {
  const allValid = documents.every((d) => d.status === 'valid')
  return (
    <Card>
      <CardHeader
        icon={FileCheck2}
        title={title}
        aside={
          allValid && (
            <Badge size="md" icon={Check} className="hidden sm:inline-flex">
              Tous les documents sont valides
            </Badge>
          )
        }
      />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:divide-x lg:divide-cream-200">
        {documents.map((d) => (
          <li
            key={d.id}
            className="flex flex-col gap-3 rounded-2xl bg-cream-50 p-4 lg:rounded-none lg:bg-transparent lg:px-4 lg:py-0 lg:first:pl-0"
          >
            <div className="flex gap-4">
              <DocThumb />
              <div className="min-w-0">
                <p className="font-bold text-ink-900">{d.title}</p>
                <p className="mt-1 text-sm text-ink-500">Vérifié le : {d.verifiedAt}</p>
                <Badge size="md" icon={Check} className="mt-2" variant={d.status === 'valid' ? 'success' : 'sun'}>
                  {d.status === 'valid' ? 'Valide' : 'En attente'}
                </Badge>
              </div>
            </div>
            <Button variant="soft" size="sm" leftIcon={Eye} className="self-start lg:self-center" onClick={() => onView?.(d)}>
              Voir le document
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
