import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AgentContext } from './useAgent'

/**
 * @typedef {(
 *   | { action: 'navigate', path: string, label?: string }
 *   | { action: 'scroll', target: string, label?: string }
 *   | { action: 'click', target: string, label?: string }
 *   | { action: 'type', target: string, value: string, label?: string }
 *   | { action: 'highlight', target: string, label?: string, ms?: number }
 *   | { action: 'wait', ms: number, label?: string }
 * )} AgentStep
 *
 * `target` is a `data-agent-target` value. A click on an element marked `data-agent-final`
 * (a send or submit button) is never fired by the agent: it shows it and waits for the person.
 */

class Stopped extends Error {}

const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

function setNativeValue(el, value) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
}

/** The option a value names: same value, same label, or the nearest number (« 18 » → « 24 mois » if 18 is missing). */
function pickOption(select, value) {
  const opts = [...select.options].filter((o) => o.value !== '')
  const v = fold(value)
  const exact = opts.find((o) => fold(o.value) === v || fold(o.textContent) === v)
    ?? opts.find((o) => v && (fold(o.textContent).includes(v) || v.includes(fold(o.value))))
  if (exact) return exact.value
  const n = parseFloat(value)
  if (Number.isNaN(n)) return null
  const nums = opts.map((o) => ({ o, n: parseFloat(o.value) })).filter((x) => !Number.isNaN(x.n))
  nums.sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n))
  return nums[0]?.o.value ?? null
}

const visible = (el) => {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0
}

export function AgentProvider({ children }) {
  const navigate = useNavigate()
  const [running, setRunning] = useState(false)
  const [state, setState] = useState('idle')
  const [label, setLabel] = useState('')
  const [target, setTarget] = useState(null) // { rect, waiting }
  const [ripple, setRipple] = useState(null) // { x, y, id }
  const [moveTick, setMoveTick] = useState(0) // bumps when the robot should re-place itself
  const runId = useRef(0)
  const activeEl = useRef(null)
  const waiting = useRef(null)

  const reset = useCallback(() => {
    activeEl.current = null
    setTarget(null)
    setRipple(null)
    setLabel('')
    setState('idle')
    setRunning(false)
  }, [])

  const stopAgent = useCallback(() => {
    runId.current += 1
    waiting.current?.()
    waiting.current = null
    reset()
  }, [reset])

  // Follow the active element while the page scrolls or re-lays out.
  const following = target != null
  useEffect(() => {
    if (!following) return undefined
    let frame
    let last = ''
    const tick = () => {
      const el = activeEl.current
      if (el && (!el.isConnected || !visible(el))) {
        // The element left the page (dialog closed, page changed): no ring on an empty spot.
        activeEl.current = null
        last = ''
        setTarget(null)
      } else if (el) {
        const r = el.getBoundingClientRect()
        const key = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`
        if (key !== last) {
          last = key
          setTarget((t) => (t ? { ...t, rect: { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom } } : t))
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [following])

  // Escape stops the agent, before a dialog underneath closes on it.
  useEffect(() => {
    if (!running) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      stopAgent()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [running, stopAgent])

  const runSteps = useCallback(async (/** @type {AgentStep[]} */ steps, { doneLabel = 'Tout est prêt !', narrate } = {}) => {
    runId.current += 1
    const id = runId.current
    const alive = () => {
      if (runId.current !== id) throw new Stopped()
    }
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)).then(alive)

    const find = async (name, timeout = 6000) => {
      const end = Date.now() + timeout
      while (Date.now() < end) {
        const el = [...document.querySelectorAll(`[data-agent-target="${CSS.escape(name)}"]`)].find(visible)
        if (el) return el
        await sleep(120)
      }
      throw new Error(`Je ne trouve pas « ${name} » sur cette page.`)
    }

    const focusOn = async (el, waitingForUser = false) => {
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
      await sleep(420)
      activeEl.current = el
      const r = el.getBoundingClientRect()
      setTarget({ rect: { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom }, waiting: waitingForUser })
      setState('moving')
      setMoveTick((t) => t + 1)
      await sleep(560)
    }

    setRunning(true)
    let waitedForUser = false
    let lastEl = null // the element of the previous step: if it left the page, the person closed the form
    // `narrate(label)` reads each step aloud while the robot does it; the next step waits for the voice.
    let said = null
    const say = (text) => (narrate && text ? Promise.resolve(narrate(text)).catch(() => {}) : null)
    const caughtUp = async () => {
      if (said) await Promise.race([said, new Promise((resolve) => setTimeout(resolve, 12000))])
      said = null
      alive()
    }
    try {
      for (const step of steps) {
        await caughtUp()
        if (lastEl && (!lastEl.isConnected || !visible(lastEl))) {
          reset()
          return false
        }
        setLabel(step.label ?? '')
        said = say(step.label)
        if (step.action === 'navigate') {
          lastEl = null
          setState('moving')
          setTarget(null)
          activeEl.current = null
          navigate(step.path)
          await sleep(450)
        } else if (step.action === 'wait') {
          setState('thinking')
          await sleep(step.ms)
        } else {
          setState('thinking')
          const el = await find(step.target)
          const final = step.action === 'click' && el.closest('[data-agent-final]')
          lastEl = step.action === 'click' && !final ? null : el // a click may open or change the page on purpose
          await focusOn(el, Boolean(final))
          if (step.action === 'scroll') {
            setState('idle')
            await sleep(300)
          } else if (step.action === 'highlight') {
            setState('idle')
            await sleep(step.ms ?? 1600)
          } else if (step.action === 'click' && final) {
            // Safe by default: the person sends. We wait for their click, or for Stop.
            setState('idle')
            setLabel(step.label ?? 'À vous : cliquez pour envoyer')
            // If the button leaves the page without that click (dialog closed, sent another way), we stop waiting.
            const clicked = await new Promise((resolve) => {
              const finish = (value) => {
                el.removeEventListener('click', onClick)
                clearInterval(watch)
                waiting.current = null
                resolve(value)
              }
              const onClick = () => finish(true)
              const watch = setInterval(() => (!el.isConnected || !visible(el)) && finish(false), 200)
              el.addEventListener('click', onClick)
              waiting.current = () => finish(false)
            })
            alive()
            if (!clicked) {
              reset()
              return false
            }
            waitedForUser = true
          } else if (step.action === 'click') {
            const r = el.getBoundingClientRect()
            setState('clicking')
            setRipple({ x: r.left + r.width / 2, y: r.top + r.height / 2, id: Date.now() })
            await sleep(240)
            el.click()
            await sleep(380)
          } else if (step.action === 'type') {
            setState('typing')
            el.focus({ preventScroll: true })
            if (el instanceof HTMLSelectElement) {
              const value = pickOption(el, step.value)
              if (value != null) {
                setNativeValue(el, value)
                el.dispatchEvent(new Event('change', { bubbles: true }))
              }
              await sleep(450)
            } else {
              const text = String(step.value ?? '')
              setNativeValue(el, '')
              el.dispatchEvent(new Event('input', { bubbles: true }))
              for (let i = 1; i <= text.length; i += 1) {
                setNativeValue(el, text.slice(0, i))
                el.dispatchEvent(new Event('input', { bubbles: true }))
                await sleep(text.length > 40 ? 18 : 30 + Math.random() * 35)
              }
              await sleep(200)
            }
          }
        }
      }
      await caughtUp()
      activeEl.current = null
      setTarget(null)
      setState('success')
      setLabel(waitedForUser ? 'Merci, c’est envoyé !' : doneLabel)
      say(waitedForUser ? 'Merci, c’est envoyé !' : doneLabel)
      await sleep(1700)
      reset()
      return true
    } catch (e) {
      if (e instanceof Stopped) return false
      activeEl.current = null
      setTarget(null)
      setState('thinking')
      setLabel(e.message)
      await new Promise((resolve) => setTimeout(resolve, 2600))
      if (runId.current === id) reset()
      return false
    }
  }, [navigate, reset])

  const value = useMemo(() => ({
    runSteps, stopAgent, isRunning: running, state, label, target, ripple, moveTick,
  }), [runSteps, stopAgent, running, state, label, target, ripple, moveTick])

  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>
}

