import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Square } from 'lucide-react'
import { cn } from '../../lib/cn'
import { AgentSpeech, RobotAvatar } from './RobotAvatar'

const M = 10 // margin to the screen edges
const GAP = 14 // space between the robot and its target

function useViewport() {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return vp
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

/** Where the robot stands next to a target: right, else left, else above, else below. Never on it. */
function beside(rect, w, h, vp) {
  let x = rect.right + GAP
  let y = rect.top + rect.height / 2 - h / 2
  let side = 'right'
  if (x + w > vp.w - M) {
    x = rect.left - GAP - w
    side = 'left'
  }
  if (x < M) {
    x = clamp(rect.right - w - 4, M, vp.w - w - M) // over the right end: labels and text start on the left
    y = rect.top - h - GAP
    side = 'top'
    if (y < M) {
      y = rect.bottom + GAP
      side = 'bottom'
    }
  }
  return { x, y: clamp(y, M, vp.h - h - M), side }
}

/**
 * The agent layer: docked robot with its menu when idle; when a task runs, the robot flies next to
 * each target, rings it, ripples on clicks, and a « Arrêter » pill (or Escape) stops it.
 * `agent` is the value of useAgent(); `items` are the menu entries { label, hint, onSelect }.
 */
export function AgentOverlay({ agent, items = [], hidden = false, title = 'Votre assistant Tamweel+' }) {
  const vp = useViewport()
  const [menu, setMenu] = useState(false)
  const [fromX, setFromX] = useState(0) // where the last flight ended, for the lean while gliding
  const small = vp.w < 640
  const { isRunning, state, label, target, ripple, stopAgent } = agent
  const size = small ? (isRunning ? 58 : 64) : 84
  const h = size * 1.14

  const dock = { x: vp.w - size - (small ? 12 : 22), y: vp.h - h - (small ? 12 : 20), side: 'dock' }
  const pos = isRunning && target ? beside(target.rect, size, h, vp) : isRunning ? { ...dock, x: vp.w / 2 - size / 2, y: vp.h * 0.35 } : dock
  const tilt = state === 'moving' ? clamp((pos.x - fromX) / 300, -1, 1) : 0

  useEffect(() => {
    if (!menu) return undefined
    const onKey = (e) => e.key === 'Escape' && setMenu(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu])

  const ring = target?.rect
  // The stop pill goes to the top when the bottom is busy: phone dialogs open as bottom sheets, and a target near the bottom.
  const stopOnTop = small || (ring && ring.bottom > vp.h - 90)
  const pillLeft = clamp(pos.x + size / 2 - 120, M, vp.w - 240 - M)

  return (
    <div className="pointer-events-none fixed inset-0 z-[70]" aria-live="polite">
      {/* glowing ring around the active target. Its exit has its own transition: the waiting blink repeats forever and would keep it on screen. */}
      <AnimatePresence>
        {isRunning && ring && (
          <motion.div
            key="ring"
            className={cn('absolute rounded-xl border-2', target.waiting ? 'border-sun-400' : 'border-[#00F0FF]')}
            style={{ boxShadow: target.waiting ? '0 0 0 4px rgba(248,196,64,.3), 0 0 26px rgba(248,196,64,.55)' : '0 0 0 4px rgba(0,240,255,.22), 0 0 24px rgba(0,240,255,.45)' }}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: target.waiting ? [1, 0.55, 1] : 1, scale: 1, left: ring.left - 6, top: ring.top - 6, width: ring.width + 12, height: ring.height + 12 }}
            exit={{ opacity: 0, transition: { duration: 0.18, repeat: 0 } }}
            transition={{ opacity: target.waiting ? { duration: 1.2, repeat: Infinity } : { duration: 0.2 }, default: { type: 'spring', stiffness: 260, damping: 26 } }}
          />
        )}
      </AnimatePresence>

      {/* click ripple */}
      <AnimatePresence>
        {ripple && (
          <motion.span
            key={ripple.id}
            className="absolute size-10 rounded-full bg-[#00F0FF]/40"
            style={{ left: ripple.x - 20, top: ripple.y - 20 }}
            initial={{ scale: 0.2, opacity: 0.9 }}
            animate={{ scale: 2.4, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>

      {/* speech pill, above the robot */}
      {(isRunning || menu) && (
        <motion.div className="absolute flex w-60 justify-center" animate={{ left: pillLeft, top: Math.max(M, pos.y - 40) }}
          transition={{ type: 'spring', stiffness: 200, damping: 24 }}>
          <AgentSpeech text={isRunning ? label : ''} tone={target?.waiting ? 'action' : 'default'} />
        </motion.div>
      )}

      {/* a click outside closes the menu */}
      {menu && !isRunning && <div className="pointer-events-auto absolute inset-0" onClick={() => setMenu(false)} aria-hidden />}

      {/* the robot */}
      <motion.div
        className={cn('absolute', !isRunning && 'pointer-events-auto')}
        initial={false}
        animate={{ left: pos.x, top: pos.y, opacity: hidden && !isRunning ? 0 : 1, scale: hidden && !isRunning ? 0.6 : 1 }}
        transition={{ type: 'spring', stiffness: 120, damping: 18, mass: 0.9 }}
        onAnimationComplete={() => setFromX(pos.x)}
      >
        {isRunning ? (
          <RobotAvatar state={state} tilt={tilt} size={size} />
        ) : (
          <button type="button" onClick={() => setMenu((m) => !m)} disabled={hidden} aria-expanded={menu}
            aria-label="Ouvrir le menu de l’assistant" className="cursor-pointer rounded-full focus-visible:ring-4 focus-visible:ring-sun-300 focus-visible:outline-none">
            <RobotAvatar state={menu ? 'thinking' : 'idle'} size={size} interactive />
          </button>
        )}
      </motion.div>

      {/* docked menu */}
      <AnimatePresence>
        {menu && !isRunning && !hidden && (
          <motion.div
            key="menu"
            role="menu"
            className="pointer-events-auto absolute w-[min(300px,calc(100vw-24px))] rounded-2xl border border-ink-200 bg-white p-2 shadow-lift"
            style={{ right: small ? 12 : 22, bottom: h + (small ? 18 : 28) }}
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
          >
            <p className="px-3 pt-2 pb-1 text-xs font-bold tracking-wide text-ink-500 uppercase">{title}</p>
            {items.map((item, i) => (
              <button key={item.label} type="button" role="menuitem"
                onClick={() => {
                  setMenu(false)
                  item.onSelect()
                }}
                className={cn('flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-start hover:bg-cream-100', i === 0 && 'bg-leaf-50 hover:bg-leaf-100')}>
                {item.icon && <item.icon className="mt-0.5 size-4 shrink-0 text-forest-700" aria-hidden />}
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink-900">{item.label}</span>
                  {item.hint && <span className="block text-xs text-ink-500">{item.hint}</span>}
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* always interruptible */}
      <AnimatePresence>
        {isRunning && (
          <motion.div key="stop" className={cn('absolute inset-x-0 flex justify-center', stopOnTop ? 'top-3' : 'bottom-4')}
            initial={{ opacity: 0, y: stopOnTop ? -10 : 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: stopOnTop ? -10 : 10 }}>
          <button
            type="button"
            onClick={stopAgent}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full bg-forest-950/90 px-4 py-2 text-xs font-semibold text-white shadow-lift backdrop-blur hover:bg-forest-900"
          >
            <Square className="size-3 fill-current" aria-hidden /> Arrêter <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium">Échap</kbd>
          </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
