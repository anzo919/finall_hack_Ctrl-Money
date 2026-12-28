/**
 * Interface language. French is the source language of the app; « تونسي » (Tunisian dialect, Arabic
 * script, right to left) is a translation layer: `translate` maps French text to Tunisian with the
 * dictionary in `tn.js` (exact phrases, then patterns for texts with numbers or names, then sentence
 * by sentence). `startDomTranslation` applies it to everything the app renders, including texts that
 * come from the server, so components keep writing French.
 *
 * Switching language reloads the page: the choice is read once, before React renders.
 */
import { EN, EN_PATTERNS } from './en'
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

/** Target languages: the whole site in Tunisian; English only for the assistant's conversation. */
const TABLES = {
  tn: { exact: new Map(Object.entries(TN).map(([k, v]) => [clean(k), v])), patterns: TN_PATTERNS },
  en: { exact: new Map(Object.entries(EN).map(([k, v]) => [clean(k), v])), patterns: EN_PATTERNS },
}

function one(t, table) {
  const hit = table.exact.get(t)
  if (hit != null) return hit
  for (const [re, rep] of table.patterns) {
    if (re.test(t)) return t.replace(re, rep)
  }
  return null
}

/** Keeps the spaces around a text node (« Fonds solidaire de » + region). */
const keep = (raw, text) => raw.match(/^\s*/)[0] + text + raw.match(/\s*$/)[0]

/**
 * In right-to-left text a plain space between two numbers is read as right to left, so « 50 000 »
 * shows as « 000 50 ». A narrow no-break space is a number separator for the browser: the amount
 * keeps its order and never wraps.
 */
export const keepNumbers = (text) => (typeof text === 'string'
  ? text.replace(/(\d)[  ](?=\d{3}(?!\d))/g, '$1 ').replace(/(\d) (?=د\.ت)/g, '$1 ') // and « د.ت » stays with its amount
  : text)

/** French → `to` (default: the interface language). The text as it is for French or when unknown. */
export function translate(text, to = lang) {
  const out = translateWords(text, to)
  return to === 'tn' ? keepNumbers(out) : out
}

function translateWords(text, to) {
  const table = TABLES[to]
  if (!table || !text || !/[A-Za-zÀ-ÿ]/.test(text)) return text
  const t = clean(text)
  const whole = one(t, table)
  if (whole != null) return keep(text, whole)
  // Sentence by sentence, joining neighbours when a longer phrase is known (« À quoi servira ce
  // crédit ? Une phrase suffit. » is one entry; « Reprenons : » + a question are two).
  const parts = t.split(/(?<=[.!?…:])\s+/)
  if (parts.length < 2) return text
  const out = []
  let hit = false
  for (let i = 0; i < parts.length;) {
    let done = false
    for (let j = parts.length; j > i; j -= 1) {
      if (i === 0 && j === parts.length) continue // the whole text was tried above
      const r = one(parts.slice(i, j).join(' '), table)
      if (r != null) {
        out.push(r)
        hit = true
        i = j
        done = true
        break
      }
    }
    if (!done) {
      out.push(parts[i])
      i += 1
    }
  }
  return hit ? keep(text, out.join(' ')) : text
}

/** Sets <html lang/dir> before the first render. */
export function applyDocumentLanguage() {
  const html = document.documentElement
  html.lang = lang === 'tn' ? 'ar-TN' : 'fr'
  html.dir = isRtl ? 'rtl' : 'ltr'
}
