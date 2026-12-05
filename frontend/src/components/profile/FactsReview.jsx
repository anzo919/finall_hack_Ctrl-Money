import { useState } from 'react'
import { Check, Sparkles, X } from 'lucide-react'
import { Badge, Button, Card, CardHeader } from '../ui'

const SOURCE = { document: 'Document', voice: 'Note vocale', bank: 'Banque', kashy: 'Kashy', manual: 'Saisie' }

/**
 * Facts the AI extracted, waiting for the person to confirm. Only confirmed facts count in the score.
 * onDecide(factId | 'all', 'confirm' | 'reject') may return a promise.
 */
export function FactsReview({ facts, onDecide }) {
  const [busy, setBusy] = useState(null)
  const proposed = facts.filter((f) => f.status === 'proposed')
  const confirmed = facts.filter((f) => f.status === 'confirmed')

  const decide = async (id, decision) => {
    setBusy(`${id}-${decision}`)
    try {
      await onDecide?.(id, decision)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader
        icon={Sparkles}
        title="Informations extraites"
        subtitle={proposed.length ? 'Vérifiez ce que l’IA a compris. Seules les informations confirmées comptent dans votre score.' : 'Vos informations confirmées.'}
        aside={proposed.length > 1 && <Button size="sm" variant="secondary" leftIcon={Check} disabled={!!busy} onClick={() => decide('all', 'confirm')}>Tout confirmer</Button>}
      />
      {facts.length === 0 && <p className="text-sm text-ink-500">Aucune information pour l’instant. Ajoutez vos documents.</p>}
      <ul className="divide-y divide-cream-200">
        {[...proposed, ...confirmed].map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink-500">{f.label} · {SOURCE[f.source] ?? f.source}</p>
              <p className="font-semibold text-ink-900">{f.value}</p>
            </div>
            {f.status === 'proposed' ? (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" leftIcon={X} disabled={!!busy} onClick={() => decide(f.id, 'reject')} aria-label={`Rejeter ${f.label}`}>
                  <span className="hidden sm:inline">Corriger</span>
                </Button>
                <Button size="sm" variant="soft" leftIcon={Check} disabled={!!busy} onClick={() => decide(f.id, 'confirm')}>
                  Confirmer
                </Button>
              </div>
            ) : (
              <Badge icon={Check}>Confirmé</Badge>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
