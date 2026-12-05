import { useState } from 'react'
import { Check, MessageSquareQuote, X } from 'lucide-react'
import { Avatar, Badge, Button, Card, CardHeader } from '../ui'
import { formatTND } from '../../lib/format'

const STATUS = {
  accepted: ['success', 'Acceptée'],
  declined: ['neutral', 'Déclinée'],
  cancelled: ['neutral', 'Annulée'],
  pending: ['sun', 'Nouvelle'],
}

/**
 * What a garant sees when someone asks them to vouch.
 * `onAccept` / `onDecline` may return a promise; buttons stay disabled while it runs.
 */
export function GuaranteeRequestCard({ request, onAccept, onDecline }) {
  const [busy, setBusy] = useState(false)
  const [variant, label] = STATUS[request.status ?? 'pending']
  const firstName = request.from?.split(' ')[0]

  const run = async (fn) => {
    setBusy(true)
    try {
      await fn?.(request)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader title="Demande de garantie" subtitle="Une personne de confiance compte sur vous" aside={<Badge variant={variant}>{label}</Badge>} />
      <div className="flex items-center gap-3">
        <Avatar name={request.from} size={52} />
        <div className="min-w-0">
          <p className="font-bold text-ink-900">{request.from}</p>
          {request.activity && <p className="text-sm text-ink-500">{request.activity}</p>}
        </div>
        <div className="ml-auto text-right">
          <p className="text-xs text-ink-500">Score</p>
          <p className="text-lg font-extrabold text-forest-700">{request.score}</p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ['Montant', formatTND(request.amount)],
          ['Durée', request.duration],
          ['Institution', request.institution],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-cream-50 px-2 py-2.5">
            <dt className="text-[11px] text-ink-500">{k}</dt>
            <dd className="text-sm font-bold break-words text-ink-900">{v}</dd>
          </div>
        ))}
      </dl>

      {request.message && (
        <blockquote className="mt-4 flex gap-2.5 rounded-2xl bg-sun-50 p-3.5 text-sm text-ink-700 italic">
          <MessageSquareQuote className="size-4 shrink-0 text-sun-600 not-italic" aria-hidden />
          {request.message}
        </blockquote>
      )}

      {request.status && request.status !== 'pending' ? (
        <p role="status" className={'mt-5 rounded-2xl p-3 text-center text-sm font-semibold ' + (request.status === 'accepted' ? 'bg-leaf-100 text-forest-800' : 'bg-cream-200 text-ink-700')}>
          {request.status === 'accepted' ? `Garantie acceptée — le dossier de ${firstName} est renforcé.` : 'Demande déclinée.'}
        </p>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="outline" leftIcon={X} disabled={busy} onClick={() => run(onDecline)}>
            Décliner
          </Button>
          <Button variant="secondary" leftIcon={Check} disabled={busy} onClick={() => run(onAccept)}>
            Accepter
          </Button>
        </div>
      )}
    </Card>
  )
}
