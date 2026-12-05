import { Calculator, Check, FileCheck2, Mic, Package, Plug, ShieldCheck, Sprout, TrendingUp } from 'lucide-react'
import { API_BASE_URL } from '../../lib/api'

/** Media paths come back relative to the API server. */
export const mediaUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : `${API_BASE_URL}${u}`)

/** How each kind of evidence looks on the activity graph. */
export const EVIDENCE = {
  proven: { label: 'Prouvé', icon: FileCheck2, badge: 'success' },
  estimated: { label: 'Estimé', icon: Calculator, badge: 'sun' },
  declared: { label: 'Déclaré', icon: Mic, badge: 'neutral' },
  verified: { label: 'Vérifié', icon: ShieldCheck, badge: 'successSolid' },
}

export const STATUS = {
  proposed: { label: 'À confirmer', badge: 'outline' },
  confirmed: { label: 'Confirmé', badge: 'success', icon: Check },
}

export const PILLAR_ICON = { identity: ShieldCheck, suppliers: Package, sales: TrendingUp, fixed: Plug, credit: Sprout }

export const PILLAR_TONE = {
  forest: { dot: 'bg-forest-600', ring: 'border-forest-600/40', soft: 'bg-leaf-50', icon: 'bg-forest-700 text-white', stroke: 'stroke-forest-600/50' },
  sun: { dot: 'bg-sun-400', ring: 'border-sun-300', soft: 'bg-sun-50', icon: 'bg-sun-300 text-forest-900', stroke: 'stroke-sun-400' },
  leaf: { dot: 'bg-leaf-300', ring: 'border-leaf-300', soft: 'bg-leaf-50', icon: 'bg-leaf-200 text-forest-800', stroke: 'stroke-leaf-300' },
  cream: { dot: 'bg-ink-400', ring: 'border-cream-300', soft: 'bg-cream-50', icon: 'bg-cream-300 text-ink-900', stroke: 'stroke-ink-300' },
}

/** Border style of a detail node: dashed while it waits for the borrower, solid once confirmed or verified. */
export const nodeFrame = (n) =>
  n.status === 'proposed'
    ? 'border-dashed border-sun-500 bg-white'
    : n.status === 'confirmed'
      ? 'border-solid border-forest-600 bg-white'
      : n.status === 'verified'
        ? 'border-solid border-forest-600 bg-leaf-50'
        : 'border-solid border-cream-300 bg-white'
