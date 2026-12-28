import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, ChevronRight, FilePlus2, Link2, Network } from 'lucide-react'
import { Badge, Button, Card, CardHeader } from '../ui'
import { cn } from '../../lib/cn'
import { GraphNodePanel } from './GraphNodePanel'
import { EVIDENCE, PILLAR_ICON, PILLAR_TONE, nodeFrame } from './graphStyle'

const WIDE = 640 // below this width the graph becomes an accordion list
const OVERVIEW_H = 440
// Pentagon around the centre. Suppliers sit next to Sales and Identity next to Fixed costs,
// so the two usual cross-document links join neighbours and never cross the centre.
const SPOTS = { identity: [0.5, 0.13], fixed: [0.84, 0.36], credit: [0.76, 0.84], sales: [0.24, 0.84], suppliers: [0.16, 0.36] }
const ROW = 112 // a detail card is about 96 px tall: keep a clear gap between cards

const fmt = (n) => `${Math.round(n).toLocaleString('fr-FR').replace(/[\s ]/g, ' ')} DT`

function useWidth() {
  const ref = useRef(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(el)
    setW(el.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

function EvidenceTag({ n, className }) {
  const ev = EVIDENCE[n.evidence]
  const Icon = ev.icon
  return (
    <span className={cn('inline-flex items-center gap-1 text-[11px] font-semibold', n.evidence === 'estimated' ? 'text-sun-700' : n.evidence === 'declared' ? 'text-ink-500' : 'text-forest-700', className)}>
      <Icon className="size-3" aria-hidden /> {ev.label}
      {n.status === 'proposed' && <span className="ms-1 rounded-full bg-sun-100 px-1.5 text-sun-700">à confirmer</span>}
    </span>
  )
}

function NodeCard({ n, onOpen, className, style }) {
  return (
    <button
      type="button"
      onClick={() => onOpen({ type: 'node', data: n })}
      style={style}
      className={cn(
        'group cursor-pointer rounded-2xl border-2 px-3.5 py-2.5 text-start shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift',
        nodeFrame(n),
        className,
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-ink-500">{n.label}</span>
        {n.links?.length > 0 && <Link2 className="size-3.5 shrink-0 text-sun-600" aria-label="Recoupé avec un autre document" />}
      </span>
      <span className="block truncate text-sm font-bold text-ink-900">{n.value}</span>
      <EvidenceTag n={n} />
    </button>
  )
}

const range = (r) => `${Math.round(r[0]).toLocaleString('fr-FR').replace(/[\s ]/g, ' ')} – ${fmt(r[1])}`

const TILE_NOTE = {
  sales_month: 'Fourchette prudente, d’après les pièces fournies',
  stock_month: 'Estimé sur les factures fournies',
  stock_observed: 'Sur les factures fournies, pas un total',
  margin_rate: 'Recoupée facture × cahier',
  fixed_month: 'Ramenées au mois',
  net_month: 'Estimé : ventes × marge − charges',
}

function Metrics({ m }) {
  const tiles = [
    ['sales_month', 'Ventes estimées / mois'],
    m.stock_month ? ['stock_month', 'Achats estimés / mois'] : ['stock_observed', 'Achats justifiés'],
    ['margin_rate', 'Marge brute observée'],
    ['fixed_month', 'Charges fixes / mois'],
    ['net_month', 'Excédent estimé / mois'],
  ].filter(([k]) => m[k])
  if (!tiles.length) return null
  return (
    <div className="mb-5">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] sm:gap-2.5">
        {tiles.map(([k, label]) => (
          <div key={k} className="rounded-2xl bg-cream-50 px-3.5 py-2.5 ring-1 ring-cream-200">
            <dt className="text-xs text-ink-500">{label}</dt>
            <dd className="text-lg font-extrabold text-forest-900">
              {k === 'margin_rate'
                ? `≈ ${Math.round(m[k].value * 100)} %`
                : m[k].range
                  ? range(m[k].range)
                  : k === 'stock_observed'
                    ? fmt(m[k].value)
                    : `≈ ${fmt(m[k].value)}`}
            </dd>
            <dd className="text-[11px] leading-snug font-semibold text-ink-500">{TILE_NOTE[k]}</dd>
          </div>
        ))}
      </dl>
      {m.net_month && (
        <p className="mt-2 text-xs text-ink-500">
          <span className="font-semibold text-ink-700">Excédent :</span> {m.net_month.calc} (valeur centrale). {m.net_month.basis}
        </p>
      )}
    </div>
  )
}

const RELIABILITY_TONE = { high: 'bg-forest-600', good: 'bg-leaf-300', low: 'bg-sun-400' }
const COVERAGE_STEPS = ['partial', 'moderate', 'solid']

/** Proof reliability and file coverage, side by side and never merged: few invoices is not a risk. */
function Quality({ q, audience }) {
  if (!q) return null
  const { reliability: r, coverage: c } = q
  const step = COVERAGE_STEPS.indexOf(c.level)
  return (
    <div className="mb-5 grid gap-2.5 md:grid-cols-2">
      <div className="rounded-2xl border border-cream-200 px-3.5 py-3">
        <p className="flex items-center gap-2 text-xs text-ink-500">
          <span className={cn('size-2.5 rounded-full', RELIABILITY_TONE[r.level])} aria-hidden />
          Fiabilité des preuves <span className="font-bold text-ink-900">{r.label}</span>
        </p>
        {r.signals.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {r.signals.map((x) => <li key={x} className="rounded-full bg-leaf-50 px-2 py-0.5 text-[11px] font-semibold text-forest-700">{x}</li>)}
          </ul>
        ) : (
          <p className="mt-1.5 text-xs text-ink-500">La CIN, la patente ou une facture STEG à votre adresse renforcent la confiance.</p>
        )}
      </div>
      <div className="rounded-2xl border border-cream-200 px-3.5 py-3">
        <p className="flex items-center gap-2 text-xs text-ink-500">
          Couverture du dossier <span className="font-bold text-ink-900">{c.label}</span>
          <span className="ms-auto flex gap-1" aria-hidden>
            {COVERAGE_STEPS.map((s, i) => <span key={s} className={cn('h-1.5 w-6 rounded-full', i <= step ? 'bg-forest-600' : 'bg-cream-200')} />)}
          </span>
        </p>
        {/* each label and value in its own element, so the page translation knows them */}
        <p className="mt-1.5 text-[11px] text-ink-500">
          {c.parts.map((p, i) => (
            <span key={p.label}>{i > 0 && ' · '}<span>{p.label}</span> : <span>{p.value}</span></span>
          ))}
        </p>
        <p className="mt-1.5 text-xs text-ink-700">
          {audience === 'lender'
            ? 'Montants constatés sur les pièces fournies par l’emprunteur, qui ne représentent pas toute son activité. Une couverture partielle n’est pas un signal de risque.'
            : 'Il est normal de ne pas avoir toutes ses factures : les montants viennent des pièces que vous avez fournies, et votre profil s’affine à chaque ajout.'}
        </p>
        {audience !== 'lender' && c.next_steps.length > 0 && (
          <p className="mt-1 text-xs text-forest-700"><span className="font-semibold">Pour affiner :</span> {c.next_steps[0]}</p>
        )}
      </div>
    </div>
  )
}

function PillarSummary({ p }) {
  if (p.summary) return <span className="block truncate text-sm font-bold text-ink-900">{p.summary}</span>
  return <span className="block text-xs font-medium text-sun-700 italic">{p.empty_short ?? 'À compléter'}</span>
}

function curve(a, b, bend = 0) {
  const mx = (a[0] + b[0]) / 2
  const my = (a[1] + b[1]) / 2
  return `M${a[0]},${a[1]} Q${mx + bend[0]},${my + bend[1]} ${b[0]},${b[1]}`
}

/** Desktop / wide card: centre, five pillars, and one pillar unfolded at a time. */
function GraphCanvas({ graph, width, focus, setFocus, onOpen }) {
  const pillar = graph.pillars.find((p) => p.id === focus)
  const nodes = pillar?.nodes ?? []
  const H = pillar ? Math.max(OVERVIEW_H, nodes.length * ROW + 56) : OVERVIEW_H
  const pillarW = Math.min(230, Math.max(170, width * 0.24))
  const nodeW = Math.min(340, width * 0.44)
  const center = pillar ? [width * 0.11, H / 2] : [width / 2, H / 2]

  const pos = (p) => (p.id === focus ? [width * 0.37, H / 2] : pillar ? center : [SPOTS[p.id][0] * width, SPOTS[p.id][1] * H])
  const nodePos = (i) => [width * 0.76, H / 2 + (i - (nodes.length - 1) / 2) * ROW]

  // Cross-document links: an arc from the anchor's pillar to each other pillar involved.
  const arcs = (() => {
    if (pillar) return []
    const byId = Object.fromEntries(graph.pillars.flatMap((p) => p.nodes.map((n) => [n.id, p.id])))
    return graph.links.flatMap((l) => {
      const from = byId[l.anchor]
      const others = [...new Set(l.nodes.map((x) => byId[x]))].filter((x) => x && x !== from)
      return others.map((to, i) => {
        const a = [SPOTS[from][0] * width, SPOTS[from][1] * H]
        const b = [SPOTS[to][0] * width, SPOTS[to][1] * H]
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const d = [m[0] - width / 2, m[1] - H / 2]
        const len = Math.hypot(...d) || 1
        const u = [d[0] / len, d[1] / len]
        return { key: `${l.id}-${to}`, link: l, path: curve(a, b, [u[0] * 100, u[1] * 100]), chip: i === 0 && [m[0] + u[0] * 50, m[1] + u[1] * 50] }
      })
    })
  })()

  return (
    <div className="relative transition-[height] duration-500 ease-out" style={{ height: H }}>
      <svg className="pointer-events-none absolute inset-0" width={width} height={H} aria-hidden>
        {graph.pillars.map((p) => {
          const at = pos(p)
          const hidden = pillar && p.id !== focus
          return (
            <path
              key={p.id}
              d={curve(center, at, [0, 0])}
              className={cn('fill-none transition-opacity duration-500', PILLAR_TONE[p.tone].stroke, hidden ? 'opacity-0' : 'opacity-100')}
              strokeWidth={2.5}
              strokeDasharray={p.nodes.length ? undefined : '6 6'}
            />
          )
        })}
        {pillar &&
          nodes.map((n, i) => (
            <path
              key={n.id}
              d={`M${width * 0.37 + pillarW / 2},${H / 2} C${width * 0.5},${H / 2} ${width * 0.6},${nodePos(i)[1]} ${nodePos(i)[0] - nodeW / 2},${nodePos(i)[1]}`}
              className={cn('fill-none animate-fade-up', n.status === 'proposed' ? 'stroke-sun-400' : 'stroke-forest-600/50')}
              strokeWidth={2}
              strokeDasharray={n.status === 'proposed' ? '5 5' : undefined}
            />
          ))}
        {arcs.map((a) => (
          <path key={a.key} d={a.path} className="animate-fade-up fill-none stroke-sun-500" strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />
        ))}
      </svg>

      {pillar && (
        <button
          type="button"
          onClick={() => setFocus(null)}
          className="absolute top-0 start-0 z-20 inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-forest-700 hover:bg-leaf-50"
        >
          <ArrowLeft className="size-3.5" aria-hidden /> Vue d’ensemble
        </button>
      )}

      {/* centre */}
      <button
        type="button"
        onClick={() => setFocus(null)}
        className={cn(
          'absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-forest-700 text-center text-white shadow-lift transition-all duration-500 ease-out',
          pillar ? 'max-w-36 px-4 py-2.5 text-xs' : 'max-w-56 px-6 py-4 text-sm',
        )}
        style={{ left: center[0], top: center[1] }}
        aria-label={pillar ? 'Revenir à la vue d’ensemble' : graph.center.label}
      >
        <span className="block font-bold">{graph.center.label}</span>
        {!pillar && graph.center.subtitle && <span className="mt-0.5 block text-xs text-leaf-200">{graph.center.subtitle}</span>}
      </button>

      {/* pillars */}
      {graph.pillars.map((p) => {
        const Icon = PILLAR_ICON[p.id]
        const t = PILLAR_TONE[p.tone]
        const at = pos(p)
        const hidden = pillar && p.id !== focus
        return (
          <button
            key={p.id}
            type="button"
            tabIndex={hidden ? -1 : 0}
            aria-expanded={p.id === focus}
            onClick={() => setFocus(p.id === focus ? null : p.id)}
            className={cn(
              'absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-2xl border-2 bg-white p-3 text-start shadow-card transition-all duration-500 ease-out hover:shadow-lift',
              p.nodes.length ? t.ring : 'border-dashed border-cream-300',
              p.id === focus && 'shadow-lift ring-4 ring-sun-200',
              hidden && 'pointer-events-none scale-50 opacity-0',
            )}
            style={{ left: at[0], top: at[1], width: pillarW }}
          >
            <span className="flex items-center gap-2">
              <span className={cn('grid size-7 shrink-0 place-items-center rounded-lg', t.icon)}><Icon className="size-4" aria-hidden /></span>
              <span className="min-w-0 flex-1 text-sm leading-tight font-bold text-ink-900">{p.label}</span>
              {p.pending > 0 && <span className="grid size-5 place-items-center rounded-full bg-sun-400 text-[11px] font-bold text-forest-900" aria-label={`${p.pending} à confirmer`}>{p.pending}</span>}
            </span>
            <span className="mt-1.5 block">
              <PillarSummary p={p} />
              <span className="text-[11px] text-ink-500">
                {p.nodes.length ? `${p.nodes.length} élément${p.nodes.length > 1 ? 's' : ''} · cliquer pour explorer` : 'Voir comment compléter'}
              </span>
            </span>
          </button>
        )
      })}

      {/* unfolded detail nodes */}
      {pillar &&
        (nodes.length ? (
          nodes.map((n, i) => (
            // The wrapper centres the card; the card itself only lifts on hover, so the two never fight over `translate`.
            <div
              key={n.id}
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2 animate-fade-up hover:z-20"
              style={{ left: nodePos(i)[0], top: nodePos(i)[1], width: nodeW, animationDelay: `${i * 50}ms` }}
            >
              <NodeCard n={n} onOpen={onOpen} className="w-full" />
            </div>
          ))
        ) : (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 animate-fade-up rounded-2xl border-2 border-dashed border-sun-300 bg-sun-50 p-4 text-sm text-ink-700"
            style={{ left: width * 0.76, top: H / 2, width: nodeW }}
          >
            {pillar.empty}
          </div>
        ))}

      {/* cross-document link chips */}
      {arcs.filter((a) => a.chip).map((a) => (
        <button
          key={`${a.key}-chip`}
          type="button"
          onClick={() => onOpen({ type: 'link', data: a.link })}
          className="absolute z-20 inline-flex -translate-x-1/2 -translate-y-1/2 animate-fade-up cursor-pointer items-center gap-1 rounded-full border border-sun-300 bg-sun-50 px-2.5 py-1 text-xs font-bold whitespace-nowrap text-sun-700 shadow-card hover:bg-sun-100"
          style={{ left: a.chip[0], top: a.chip[1] }}
        >
          <Link2 className="size-3.5" aria-hidden /> {a.link.label}
        </button>
      ))}
    </div>
  )
}

/** Narrow screens: the same pillars as an accordion, the same detail panel. */
function GraphList({ graph, focus, setFocus, onOpen }) {
  return (
    <div className="space-y-2.5">
      <div className="mx-auto w-fit rounded-full bg-forest-700 px-5 py-2.5 text-center text-sm font-bold text-white shadow-lift">{graph.center.label}</div>
      {graph.pillars.map((p) => {
        const Icon = PILLAR_ICON[p.id]
        const t = PILLAR_TONE[p.tone]
        const open = focus === p.id
        return (
          <div key={p.id} className={cn('rounded-2xl border-2 bg-white', p.nodes.length ? t.ring : 'border-dashed border-cream-300')}>
            <button type="button" aria-expanded={open} onClick={() => setFocus(open ? null : p.id)} className="flex w-full cursor-pointer items-center gap-3 p-3 text-start">
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', t.icon)}><Icon className="size-4" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink-900">{p.label}</span>
                <span className="block truncate text-xs text-ink-500">{p.summary ?? p.empty_short ?? 'À compléter'}</span>
              </span>
              {p.pending > 0 && <span className="grid size-5 place-items-center rounded-full bg-sun-400 text-[11px] font-bold text-forest-900">{p.pending}</span>}
              <ChevronDown className={cn('size-5 text-ink-400 transition-transform', open && 'rotate-180')} aria-hidden />
            </button>
            {open && (
              <div className="space-y-2 border-t border-cream-200 p-3">
                {p.nodes.length ? (
                  p.nodes.map((n) => <NodeCard key={n.id} n={n} onOpen={onOpen} className="w-full animate-fade-up" />)
                ) : (
                  <p className="rounded-xl bg-sun-50 p-3 text-sm text-ink-700">{p.empty}</p>
                )}
              </div>
            )}
          </div>
        )
      })}
      {graph.links.length > 0 && (
        <div className="pt-1">
          <p className="mb-1.5 text-xs font-bold tracking-wide text-ink-500 uppercase">Recoupements</p>
          {graph.links.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onOpen({ type: 'link', data: l })}
              className="mb-1.5 flex w-full cursor-pointer items-center gap-2 rounded-xl bg-sun-50 px-3 py-2 text-start text-sm"
            >
              <Link2 className="size-4 shrink-0 text-sun-600" aria-hidden />
              <span className="font-semibold text-ink-900">{l.label}</span>
              <ChevronRight className="ms-auto size-4 text-ink-400" aria-hidden />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Activity graph built from the borrower's papers and voice notes (backend: documents/graph.py).
 * Five pillars around the business; a click unfolds a pillar, a click on a detail opens its proof.
 * onDecide(factId, 'confirm' | 'reject') makes the panel actionable; leave it out for read-only views.
 * onAddDocuments shows « Ajouter des pièces »: new pieces are cross-checked with the earlier ones and the map is rebuilt.
 */
export function ActivityGraph({
  data,
  title = 'Carte de votre activité',
  subtitle = 'Construite à partir de vos documents et notes vocales. Cliquez sur une partie pour l’explorer.',
  onDecide,
  showMetrics = true,
  audience = 'borrower',
  onAddDocuments,
}) {
  const [ref, width] = useWidth()
  const [focus, setFocus] = useState(null)
  const [open, setOpen] = useState(null)

  // Keep the panel on the fresh copy of the node after a decision; close it if the node is gone.
  const current = useMemo(() => {
    if (!open) return null
    if (open.type === 'link') {
      const l = data.links.find((x) => x.id === open.data.id)
      return l ? { type: 'link', data: l } : null
    }
    const n = data.pillars.flatMap((p) => p.nodes).find((x) => x.id === open.data.id)
    return n ? { type: 'node', data: n } : null
  }, [open, data])
  const close = useCallback(() => setOpen(null), [])

  return (
    <Card>
      <CardHeader
        icon={Network}
        title={title}
        subtitle={subtitle}
        aside={data.pending > 0 && onDecide && <Badge variant="sun">{data.pending} à confirmer</Badge>}
      />
      {onAddDocuments && (
        <div className="-mt-2 mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-cream-50 px-3 py-2 text-xs text-ink-700">
          <span className="min-w-0 flex-1">Une nouvelle facture, un autre jour de ventes ? Ajoutez-les : la carte se recalcule avec toutes vos pièces.</span>
          <Button size="sm" variant="soft" leftIcon={FilePlus2} onClick={onAddDocuments}>Ajouter des pièces</Button>
        </div>
      )}
      {showMetrics && <Metrics m={data.metrics} />}
      <Quality q={data.quality} audience={audience} />
      <div ref={ref}>
        {width >= WIDE ? (
          <GraphCanvas graph={data} width={width} focus={focus} setFocus={setFocus} onOpen={setOpen} />
        ) : width > 0 ? (
          <GraphList graph={data} focus={focus} setFocus={setFocus} onOpen={setOpen} />
        ) : null}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-cream-200 pt-3 text-xs text-ink-500" aria-label="Légende">
        {Object.entries(EVIDENCE).map(([k, ev]) => {
          const Icon = ev.icon
          return <li key={k} className="inline-flex items-center gap-1"><Icon className="size-3.5" aria-hidden /> {ev.label}</li>
        })}
        <li className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded border-2 border-dashed border-sun-500" /> À confirmer</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded border-2 border-forest-600" /> Confirmé</li>
        <li className="inline-flex items-center gap-1"><Link2 className="size-3.5 text-sun-600" aria-hidden /> Recoupé entre documents</li>
      </ul>
      <GraphNodePanel item={current} graph={data} onClose={close} onOpenNode={setOpen} onDecide={onDecide} />
    </Card>
  )
}
