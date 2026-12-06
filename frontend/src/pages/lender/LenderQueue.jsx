import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, ClipboardList } from 'lucide-react'
import { Alert, Avatar, Badge, Card, EmptyState, Loading, Tabs } from '../../components'
import { useAuth } from '../../context/AuthContext'
import { useApi } from '../../hooks/useApi'
import { STATUS_BADGE } from '../../lib/credit'
import { formatDate, formatTND } from '../../lib/format'

const GROUPS = [
  { id: 'instruction', label: 'À instruire', match: ['SUBMITTED', 'INSTRUCTION', 'POSTPONED'] },
  { id: 'committee', label: 'Comité', match: ['PRE_COMMITTEE'] },
  { id: 'contract', label: 'Offre et contrat', match: ['OFFER', 'CONTRACT'] },
  { id: 'payment', label: 'Paiement', match: ['PAYMENT'] },
  { id: 'disbursed', label: 'Versées', match: ['DISBURSED', 'CLOSED'] },
  { id: 'closed', label: 'Refusées ou retirées', match: ['REJECTED', 'WITHDRAWN'] },
]

export function LenderQueue() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const q = useApi('/lender/requests/')
  const [tab, setTab] = useState('instruction')

  if (q.loading && !q.data) return <Loading />
  if (q.error) return <Alert tone="error">{q.error}</Alert>

  const list = (g) => {
    const rows = q.data.filter((r) => g.match.includes(r.status))
    if (!rows.length) return <EmptyState icon={ClipboardList} title="Rien ici pour l’instant" />
    return (
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => navigate(`/lender/requests/${r.id}`)}
              className="flex w-full cursor-pointer flex-wrap items-center gap-3 rounded-2xl border border-cream-200 bg-white p-3 text-start transition hover:border-sun-300 hover:bg-sun-50 sm:flex-nowrap">
              <Avatar name={r.borrower.name} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-ink-900">{r.borrower.name}</span>
                <span className="block truncate text-xs text-ink-500">{[r.borrower.activity, r.borrower.region].filter(Boolean).join(' · ')} — {r.purpose}</span>
              </span>
              <span className="text-end">
                <span className="block font-bold text-ink-900">{formatTND(r.terms?.approved_amount ?? r.amount)}</span>
                <span className="block text-xs text-ink-500">{r.terms?.approved_months ?? r.duration_months} mois · {formatDate(r.created_at)}</span>
              </span>
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-leaf-100 text-lg font-extrabold text-forest-800" title="Score avec vos pondérations">{r.score}</span>
              <span className="flex flex-col items-end gap-1">
                <Badge variant={STATUS_BADGE[r.status]}>{r.status_label}</Badge>
                {r.sla && <Badge variant={r.sla.late ? 'danger' : r.sla.urgent ? 'sun' : 'neutral'}>{r.sla.label}</Badge>}
              </span>
              <ChevronRight className="hidden size-5 text-ink-400 sm:block" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Demandes de crédit</h1>
        <p className="mt-1 text-sm text-ink-700">{user.institution?.name} · dossiers pré-analysés, score calculé avec vos pondérations.</p>
      </div>
      <Card>
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={GROUPS.map((g) => ({ id: g.id, label: `${g.label} (${q.data.filter((r) => g.match.includes(r.status)).length})`, content: list(g) }))}
        />
      </Card>
    </>
  )
}
