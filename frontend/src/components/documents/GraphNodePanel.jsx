import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Calculator, Check, ExternalLink, FileText, Link2, X } from 'lucide-react'
import { Badge, Button } from '../ui'
import { cn } from '../../lib/cn'
import { EVIDENCE, STATUS, mediaUrl } from './graphStyle'

function DocumentPreview({ docs }) {
  const [active, setActive] = useState(0)
  const doc = docs[Math.min(active, docs.length - 1)]
  if (!doc) return null
  const url = mediaUrl(doc.url)
  const isPdf = doc.mime_type === 'application/pdf'
  return (
    <div>
      {docs.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-1.5" role="tablist" aria-label="Pièces sources">
          {docs.map((d, i) => (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={cn(
                'cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                i === active ? 'bg-forest-700 text-white' : 'bg-cream-200 text-ink-700 hover:bg-cream-300',
              )}
            >
              {d.kind_label}
            </button>
          ))}
        </div>
      )}
      <div className="overflow-hidden rounded-2xl border border-cream-200 bg-cream-50">
        {isPdf ? (
          <iframe title={doc.name} src={url} className="h-80 w-full bg-white" />
        ) : (
          <a href={url} target="_blank" rel="noreferrer" className="block">
            <img src={url} alt={`Pièce : ${doc.name}`} className="max-h-96 w-full object-contain" />
          </a>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-cream-200 px-3 py-2 text-xs">
          <span className="min-w-0 truncate text-ink-700"><FileText className="mr-1 inline size-3.5" aria-hidden />{doc.name}</span>
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 font-semibold text-forest-700 hover:underline">
            Ouvrir <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </div>
      </div>
    </div>
  )
}

/**
 * Slide-over with everything behind one graph node (or one cross-document link):
 * the value, how it is proven or estimated, the calculation, the source papers with a preview,
 * and Confirm / Reject when the borrower can decide.
 */
export function GraphNodePanel({ item, graph, onClose, onOpenNode, onDecide }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(null)

  useEffect(() => {
    if (!item) return undefined
    const prev = document.activeElement
    ref.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [item, onClose])

  if (!item) return null
  const isLink = item.type === 'link'
  const n = item.data
  const allNodes = graph.pillars.flatMap((p) => p.nodes)
  const pillar = !isLink && graph.pillars.find((p) => p.id === n.pillar)
  const related = isLink
    ? allNodes.filter((x) => n.nodes.includes(x.id))
    : graph.links.filter((l) => n.links?.includes(l.id))
  const sourceIds = isLink ? [...new Set(related.flatMap((x) => x.sources))] : n.sources
  const docs = sourceIds.map((id) => graph.documents[String(id)]).filter(Boolean)
  const ev = !isLink && EVIDENCE[n.evidence]
  const st = !isLink && STATUS[n.status]

  const decide = async (decision) => {
    setBusy(decision)
    try {
      await onDecide(n.fact_id, decision)
    } finally {
      setBusy(null)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div className="absolute inset-0 bg-forest-950/30 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <aside
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={isLink ? n.label : n.label}
        className="relative flex h-full w-full max-w-md animate-fade-up flex-col overflow-y-auto bg-white shadow-lift outline-none"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-cream-200 bg-white/95 px-5 py-4 backdrop-blur">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">{isLink ? 'Recoupement entre documents' : pillar?.label}</p>
            <h2 className="text-lg font-bold text-ink-900">{n.label}</h2>
          </div>
          <button type="button" onClick={onClose} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-cream-100" aria-label="Fermer">
            <X className="size-5" />
          </button>
        </header>

        <div className="space-y-5 px-5 py-5">
          {isLink ? (
            <p className="text-sm text-ink-700">{n.description}</p>
          ) : (
            <>
              <div>
                <p className="text-xl font-extrabold text-forest-900">{n.value}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge variant={ev.badge} icon={ev.icon}>{n.evidence_label}</Badge>
                  {st && <Badge variant={st.badge} icon={st.icon}>{st.label}</Badge>}
                </div>
              </div>
              {n.calc && (
                <div className="rounded-2xl bg-cream-100 p-3.5 text-sm text-ink-700">
                  <p className="mb-1 flex items-center gap-1.5 font-semibold text-ink-900"><Calculator className="size-4" aria-hidden /> Comment c’est établi</p>
                  {n.calc}
                </div>
              )}
              {n.detail?.length > 0 && (
                <dl className="divide-y divide-cream-200 text-sm">
                  {n.detail.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-2">
                      <dt className="text-ink-500">{k}</dt>
                      <dd className="text-right font-semibold text-ink-900">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </>
          )}

          {related.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-ink-900"><Link2 className="size-4" aria-hidden /> {isLink ? 'Informations reliées' : 'Recoupé avec'}</p>
              <ul className="space-y-1.5">
                {related.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => onOpenNode(isLink ? { type: 'node', data: r } : { type: 'link', data: r })}
                      className="block w-full cursor-pointer rounded-xl bg-sun-50 px-3 py-2 text-left text-sm hover:bg-sun-100"
                    >
                      <span className="block font-semibold text-ink-900">{r.label}</span>
                      <span className="block text-xs text-ink-500">{isLink ? r.value : r.description}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <p className="mb-2 text-sm font-bold text-ink-900">Pièces d’origine</p>
            {docs.length ? (
              <DocumentPreview key={`${item.type}-${n.id}`} docs={docs} />
            ) : (
              <p className="rounded-2xl border border-dashed border-cream-300 p-3 text-sm text-ink-500">
                {n.evidence === 'verified' ? 'Vérifié directement par la plateforme.' : 'Aucune pièce : information dite par la personne. Ajoutez un document pour la prouver.'}
              </p>
            )}
          </div>
        </div>

        {!isLink && onDecide && n.fact_id && n.status === 'proposed' && (
          <footer className="sticky bottom-0 mt-auto flex gap-2 border-t border-cream-200 bg-white px-5 py-4">
            <Button variant="outline" leftIcon={X} disabled={!!busy} onClick={() => decide('reject')} className="flex-1">Ce n’est pas juste</Button>
            <Button variant="secondary" leftIcon={Check} disabled={!!busy} onClick={() => decide('confirm')} className="flex-1">Confirmer</Button>
          </footer>
        )}
      </aside>
    </div>,
    document.body,
  )
}
