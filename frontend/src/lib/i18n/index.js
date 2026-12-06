/**
 * Interface language. French is the source language of the app; « تونسي » (Tunisian dialect, Arabic
 * script, right to left) is a translation layer: `translate` maps French text to Tunisian with the
 * dictionary in `tn.js` (exact phrases, then patterns for texts with numbers or names, then sentence
 * by sentence). `startDomTranslation` applies it to everything the app renders, including texts that
 * come from the server, so components keep writing French.
 *
 * Switching language reloads the page: the choice is read once, before React renders.
 */
import { TN, TN_PATTERNS } from './tn'

const KEY = 'tamweel.lang'

export const LANGS = [
  { id: 'fr', label: 'Français', short: 'FR' },
  { id: 'tn', label: 'تونسي', short: 'تونسي' },
]

export const lang = (() => {
  try {
    return localStorage.getItem(KEY) === 'tn' ? 'tn' : 'fr'
  } catch {
    return 'fr'
  }
})()

export const isRtl = lang === 'tn'

export function setLang(id) {
  if (id === lang) return
  try {
    localStorage.setItem(KEY, id)
  } catch { /* private mode: the choice lasts for this page only */ }
  window.location.reload()
}

const clean = (t) => String(t).replace(/[  ]/g, ' ').replace(/'/g, '’').replace(/\s+/g, ' ').trim()

const EXACT = new Map(Object.entries(TN).map(([k, v]) => [clean(k), v]))

function one(t) {
  const hit = EXACT.get(t)
  if (hit != null) return hit
  for (const [re, rep] of TN_PATTERNS) {
    if (re.test(t)) return t.replace(re, rep)
  }
  return null
}

/** Keeps the spaces around a text node (« Fonds solidaire de » + region). */
const keep = (raw, text) => raw.match(/^\s*/)[0] + text + raw.match(/\s*$/)[0]

/** French → Tunisian when the interface is in Tunisian; the text as it is otherwise or when unknown. */
export function translate(text, to = lang) {
  if (to !== 'tn' || !text || !/[A-Za-zÀ-ÿ]/.test(text)) return text
  const t = clean(text)
  const whole = one(t)
  if (whole != null) return keep(text, whole)
  const parts = t.split(/(?<=[.!?…])\s+/)
  if (parts.length < 2) return text
  let hit = false
  const out = parts.map((p) => {
    const r = one(p)
    if (r == null) return p
    hit = true
    return r
  })
  return hit ? keep(text, out.join(' ')) : text
}

/** Sets <html lang/dir> before the first render. */
export function applyDocumentLanguage() {
  const html = document.documentElement
  html.lang = lang === 'tn' ? 'ar-TN' : 'fr'
  html.dir = isRtl ? 'rtl' : 'ltr'
}
