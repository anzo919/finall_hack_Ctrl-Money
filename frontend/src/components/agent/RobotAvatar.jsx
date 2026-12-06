import { useId, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { cn } from '../../lib/cn'

const CYAN = '#00F0FF'
const GREEN = '#15803D'

/** Eyes for each state: open ovals, looking up (thinking), down (typing), squint (clicking), happy arcs (success). */
function Eyes({ state, glow }) {
  if (state === 'success') {
    return (
      <g stroke={CYAN} strokeWidth="3.4" strokeLinecap="round" fill="none" filter={glow}>
        <path d="M45 57 q5 -6 10 0" />
        <path d="M65 57 q5 -6 10 0" />
      </g>
    )
  }
  const dy = state === 'thinking' ? -3 : state === 'typing' ? 2.5 : 0
  const ry = state === 'clicking' ? 2 : 5.2
  return (
    <motion.g
      fill={CYAN}
      filter={glow}
      animate={{ scaleY: [1, 1, 0.1, 1, 1] }}
      transition={{ duration: 4.2, times: [0, 0.9, 0.93, 0.96, 1], repeat: Infinity }}
      style={{ originX: '60px', originY: '55px' }}
    >
      <motion.ellipse cx="50" cy={55 + dy} rx="4.6" animate={{ ry, cy: 55 + dy }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} />
      <motion.ellipse cx="70" cy={55 + dy} rx="4.6" animate={{ ry, cy: 55 + dy }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} />
    </motion.g>
  )
}

function Mouth({ state, glow }) {
  const d = {
    idle: 'M54 65 q6 4 12 0',
    moving: 'M55 65.5 q5 2.5 10 0',
    thinking: 'M56 66 h8',
    clicking: 'M55 65 q5 3 10 0',
    typing: 'M53 66 q2.3 -2 4.6 0 t4.6 0 t4.6 0',
    success: 'M51 63.5 q9 8 18 0',
  }[state] ?? 'M54 65 q6 4 12 0'
  return (
    <motion.path d={d} animate={{ d }} transition={{ duration: 0.25 }} stroke={CYAN} strokeWidth="2.6"
      strokeLinecap="round" fill="none" filter={glow} />
  )
}

/**
 * Glossy 2.5D robot mascot, drawn in SVG (no 3D model): radial gradients, a highlight and a soft
 * shadow give the volume; a light CSS 3D tilt follows the pointer when `interactive`.
 * States: idle, thinking, moving, clicking, typing, success.
 */
export function RobotAvatar({ state = 'idle', tilt = 0, size = 92, interactive = false, className }) {
  const id = useId().replace(/:/g, '')
  const [lean, setLean] = useState({ x: 0, y: 0 })
  const g = (name) => `url(#${name}-${id})`
  const glow = `url(#glow-${id})`
  const success = state === 'success'

  return (
    <motion.div
      className={cn('relative select-none', className)}
      style={{ width: size, height: size * 1.14, perspective: 400 }}
      onPointerMove={interactive ? (e) => {
        const r = e.currentTarget.getBoundingClientRect()
        setLean({ x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 })
      } : undefined}
      onPointerLeave={interactive ? () => setLean({ x: 0, y: 0 }) : undefined}
      aria-hidden
    >
      {/* floor shadow: smaller when the robot floats up */}
      <motion.div
        className="absolute bottom-0 left-[21%] h-[9%] w-[58%] rounded-[50%] bg-forest-950/25 blur-[3px]"
        animate={state === 'moving' ? { scaleX: 0.7, opacity: 0.35 } : { scaleX: [1, 0.85, 1], opacity: [0.5, 0.35, 0.5] }}
        transition={state === 'moving' ? { duration: 0.3 } : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute inset-0"
        style={{ transformStyle: 'preserve-3d' }}
        animate={{
          y: state === 'moving' ? -6 : state === 'clicking' ? 3 : [0, -4, 0],
          rotateZ: tilt * 12,
          rotateY: lean.x * 14 + tilt * 10,
          rotateX: -lean.y * 10,
          scale: state === 'clicking' ? 0.94 : 1,
        }}
        transition={{
          y: state === 'moving' || state === 'clicking' ? { type: 'spring', stiffness: 260, damping: 18 } : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
          default: { type: 'spring', stiffness: 180, damping: 16 },
        }}
      >
        <svg viewBox="0 0 120 137" width="100%" height="100%" className="overflow-visible drop-shadow-[0_8px_10px_rgba(15,42,23,0.28)]">
          <defs>
            <radialGradient id={`shell-${id}`} cx="35%" cy="28%" r="80%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#eef2f3" />
              <stop offset="100%" stopColor="#bfcacf" />
            </radialGradient>
            <radialGradient id={`visor-${id}`} cx="40%" cy="30%" r="85%">
              <stop offset="0%" stopColor="#2a3446" />
              <stop offset="70%" stopColor="#111827" />
              <stop offset="100%" stopColor="#05080f" />
            </radialGradient>
            <radialGradient id={`green-${id}`} cx="35%" cy="30%" r="80%">
              <stop offset="0%" stopColor="#3fbf68" />
              <stop offset="55%" stopColor={GREEN} />
              <stop offset="100%" stopColor="#0d4f25" />
            </radialGradient>
            <linearGradient id={`leaf-${id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="100%" stopColor={GREEN} />
            </linearGradient>
            <filter id={`glow-${id}`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="1.6" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* antenna with a curved leaf */}
          <path d="M60 24 C60 16 62 12 66 9" stroke={GREEN} strokeWidth="3" strokeLinecap="round" fill="none" />
          <motion.path
            d="M66 9 C70 1 81 0 86 3 C83 10 74 14 66 9 Z"
            fill={g('leaf')}
            animate={{ rotate: state === 'thinking' ? [0, 10, -6, 0] : [0, 4, 0] }}
            transition={{ duration: state === 'thinking' ? 1.2 : 3, repeat: Infinity, ease: 'easeInOut' }}
            style={{ originX: '66px', originY: '9px' }}
          />
          <path d="M67 8.5 C72 6 78 5 83 4" stroke="#bbf7d0" strokeWidth="0.9" fill="none" opacity="0.8" />

          {/* arms (behind the torso) */}
          <rect x="22" y="94" width="11" height="24" rx="5.5" fill={g('shell')} />
          <AnimatePresence initial={false} mode="wait">
            {success ? (
              <motion.g key="thumb" initial={{ rotate: 40, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 40, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 14 }} style={{ originX: '92px', originY: '96px' }}>
                <rect x="87" y="76" width="11" height="24" rx="5.5" fill={g('shell')} transform="rotate(-18 92 96)" />
                <circle cx="96" cy="74" r="7" fill={g('shell')} />
                <rect x="93.5" y="61" width="5" height="11" rx="2.5" fill={g('shell')} />
              </motion.g>
            ) : (
              <motion.rect key="arm" x="87" y="94" width="11" height="24" rx="5.5" fill={g('shell')}
                initial={{ opacity: 0 }} animate={{ opacity: 1, rotate: state === 'clicking' ? -25 : 0 }} exit={{ opacity: 0 }}
                style={{ originX: '92px', originY: '96px' }} />
            )}
          </AnimatePresence>

          {/* torso, shoulders, chest emblem */}
          <rect x="33" y="86" width="54" height="40" rx="18" fill={g('shell')} />
          <circle cx="34" cy="95" r="8" fill={g('green')} />
          <circle cx="86" cy="95" r="8" fill={g('green')} />
          <path d="M57 109 C53 104 54 99 59 97 C61 102 60 106 57 109 Z" fill={g('leaf')} />
          <g transform="translate(64 103)">
            {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-3.2" rx="1.9" ry="3" fill="#facc15" transform={`rotate(${a})`} />)}
            <circle r="1.8" fill="#f59e0b" />
          </g>
          <ellipse cx="46" cy="94" rx="7" ry="3" fill="#fff" opacity="0.7" />

          {/* neck ring */}
          <ellipse cx="60" cy="85" rx="15" ry="4.5" fill={g('green')} />

          {/* head */}
          <rect x="20" y="22" width="80" height="62" rx="28" fill={g('shell')} />
          <circle cx="19" cy="54" r="9" fill={g('green')} />
          <circle cx="101" cy="54" r="9" fill={g('green')} />
          <rect x="30" y="35" width="60" height="38" rx="17" fill={g('visor')} />
          <path d="M37 41 C45 37 60 36 70 37" stroke="#fff" strokeOpacity="0.18" strokeWidth="3" strokeLinecap="round" fill="none" />
          <Eyes state={state} glow={glow} />
          <Mouth state={state} glow={glow} />
          {state === 'thinking' && (
            <g fill={CYAN} filter={glow}>
              {[0, 1, 2].map((i) => (
                <motion.circle key={i} cx={52 + i * 8} cy="44" r="1.4" animate={{ opacity: [0.2, 1, 0.2] }}
                  transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />
              ))}
            </g>
          )}
          <ellipse cx="38" cy="30" rx="10" ry="4" fill="#fff" opacity="0.85" transform="rotate(-18 38 30)" />
        </svg>
      </motion.div>
    </motion.div>
  )
}

/** The short pill next to the robot that says what it is doing. */
export function AgentSpeech({ text, tone = 'default', className }) {
  return (
    <AnimatePresence mode="wait">
      {text && (
        <motion.div
          key={text}
          initial={{ opacity: 0, y: 6, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
          className={cn(
            'max-w-[240px] rounded-2xl px-3 py-1.5 text-xs font-semibold shadow-lift',
            tone === 'action' ? 'bg-sun-400 text-forest-900' : 'bg-forest-900 text-white',
            className,
          )}
          role="status"
        >
          {text}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
