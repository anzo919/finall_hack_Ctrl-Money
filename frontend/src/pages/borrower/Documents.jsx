import { useState } from 'react'
import { FileText } from 'lucide-react'
import {
  ActivityGraph, Alert, AnalysisProgress, Badge, Card, CardHeader, DocumentUpload, EmptyState, FactsReview, Loading, Textarea, useToast,
} from '../../components'
import { formatDate, formatTND } from '../../lib/format'
import { useAnalysis } from './useAnalysis'

export function Documents() {
  const toast = useToast()
  const a = useAnalysis({ onAnalysed: () => toast('Analyse terminée.') })
  const [project, setProject] = useState(null)

  if (!a.profile.data || !a.docs.data) return <Loading />
  const docs = a.docs.data.documents
  const showProgress = a.analysing || a.job?.state === 'FAILED'

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Mes documents</h1>
      {a.error && <Alert tone="error">{a.error}</Alert>}
      <div className="grid gap-5 lg:grid-cols-2">
        <div id="add-pieces" className="scroll-mt-24" data-agent-target="documents-upload">
        <DocumentUpload onSubmit={(payload) => a.upload(payload, project ?? undefined)} loading={a.uploading || a.analysing}>
          {a.profile.data.activity_map?.has_evidence && (
            <Alert tone="info" className="mb-4">Vous pouvez ajouter des pièces à tout moment. Elles sont recoupées avec celles déjà envoyées et votre carte d’activité se met à jour. Les informations déjà confirmées restent confirmées.</Alert>
          )}
          <Textarea
            className="mb-4"
            label="Votre projet"
            value={project ?? a.profile.data.project_description}
            onChange={(e) => setProject(e.target.value)}
            hint="Enregistré avec votre prochain envoi."
          />
        </DocumentUpload>
        </div>
        {showProgress ? (
          <AnalysisProgress progress={a.job?.progress ?? 0} stage={a.job?.stage} failed={a.job?.state === 'FAILED'} error={a.job?.error} onRetry={a.job?.can_retry ? a.retry : undefined} />
        ) : (
          <FactsReview facts={a.facts.data ?? []} onDecide={a.decide} />
        )}
      </div>
      {showProgress && a.facts.data?.length > 0 && <FactsReview facts={a.facts.data} onDecide={a.decide} />}
      {a.profile.data.activity_map?.has_evidence && (
        <ActivityGraph
          data={a.profile.data.activity_map}
          onDecide={a.decide}
          onAddDocuments={() => document.getElementById('add-pieces')?.scrollIntoView({ behavior: 'smooth' })}
        />
      )}

      <Card>
        <CardHeader icon={FileText} title="Documents analysés" subtitle={`${docs.length} document(s)`} />
        {docs.length === 0 ? (
          <EmptyState icon={FileText} title="Aucun document">Photographiez vos factures, reçus ou bilans : même écrits à la main.</EmptyState>
        ) : (
          <ul className="divide-y divide-cream-200">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                <Badge variant={d.kind === 'pending' ? 'sun' : 'success'}>{d.kind_label}</Badge>
                <a href={d.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-semibold text-ink-900 hover:text-forest-700 hover:underline">{d.name}</a>
                {d.extracted?.counterparty && <span className="text-ink-500">{d.extracted.counterparty}</span>}
                {d.extracted?.amount != null && <span className="font-semibold text-ink-900">{formatTND(d.extracted.amount)}</span>}
                <span className="text-ink-400">{formatDate(d.extracted?.date || d.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
