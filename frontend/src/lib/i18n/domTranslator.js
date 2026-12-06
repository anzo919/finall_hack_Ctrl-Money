import { translate } from './index'

const ATTRS = ['placeholder', 'aria-label', 'title', 'alt']
const SKIP = 'script, style, textarea, code, pre, [translate="no"], .notranslate'
/** Attributes are translated on form fields too (a textarea's placeholder), never their value. */
const SKIP_ATTRS = 'script, style, code, pre, [translate="no"], .notranslate'

function textNode(node) {
  const v = node.nodeValue
  if (!v || !/[A-Za-zÀ-ÿ]/.test(v)) return
  if (node.parentElement?.closest(SKIP)) return
  const t = translate(v)
  if (t !== v) node.nodeValue = t
}

function element(el) {
  if (el.closest(SKIP_ATTRS)) return
  for (const a of ATTRS) {
    const v = el.getAttribute(a)
    if (v) {
      const t = translate(v)
      if (t !== v) el.setAttribute(a, t)
    }
  }
}

function walk(root) {
  if (root.nodeType === Node.TEXT_NODE) return textNode(root)
  if (root.nodeType !== Node.ELEMENT_NODE) return undefined
  element(root)
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) textNode(n)
    else element(n)
  }
  return undefined
}

/**
 * Translates what React renders, as it renders it. React updates a text node only when its own
 * value changes, so a translated node stays translated, and a changed one is translated again.
 * Form values are never touched; mark user content with translate="no".
 */
export function startDomTranslation(root = document.body) {
  walk(root)
  document.title = translate(document.title)
  const obs = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') textNode(m.target)
      else if (m.type === 'attributes') element(m.target)
      else m.addedNodes.forEach(walk)
    }
  })
  obs.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS })
  const title = new MutationObserver(() => {
    const t = translate(document.title)
    if (t !== document.title) document.title = t
  })
  const head = document.querySelector('title')
  if (head) title.observe(head, { childList: true, characterData: true, subtree: true })
  return () => {
    obs.disconnect()
    title.disconnect()
  }
}
