import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Trash2 } from 'lucide-react'
import { cn } from '../../lib/cn'

const BARS = 36
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/**
 * Records a short voice note with the browser microphone (MediaRecorder).
 * Calls `onChange(blob | null)` when a recording is ready or removed.
 */
export function VoiceNoteRecorder({ onChange, maxSeconds = 120 }) {
  const [state, setState] = useState('idle') // idle | recording | recorded | error
  const [seconds, setSeconds] = useState(0)
  const [url, setUrl] = useState(null)
  const recRef = useRef(null)
  const timerRef = useRef(null)

  useEffect(
    () => () => {
      clearInterval(timerRef.current)
      recRef.current?.stream.getTracks().forEach((t) => t.stop())
    },
    [],
  )

  useEffect(() => () => url && URL.revokeObjectURL(url), [url])

  const stop = () => {
    clearInterval(timerRef.current)
    if (recRef.current?.state === 'recording') recRef.current.stop()
  }

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      const chunks = []
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunks, { type: rec.mimeType })
        setUrl(URL.createObjectURL(blob))
        setState('recorded')
        onChange?.(blob)
      }
      recRef.current = rec
      rec.start()
      setSeconds(0)
      setState('recording')
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= maxSeconds) stop()
          return s + 1
        })
      }, 1000)
    } catch {
      setState('error')
    }
  }

  const reset = () => {
    setUrl(null)
    setSeconds(0)
    setState('idle')
    onChange?.(null)
  }

  return (
    <div>
      <div className="flex items-center gap-3 rounded-2xl border border-ink-200 bg-white px-3 py-2.5">
        <span className="w-11 shrink-0 text-xs font-medium tabular-nums text-ink-500">{fmt(seconds)}</span>

        {state === 'recorded' && url ? (
          <audio src={url} controls className="h-9 min-w-0 flex-1" />
        ) : (
          <div className="flex h-8 min-w-0 flex-1 items-center gap-[3px] overflow-hidden" aria-hidden>
            {Array.from({ length: BARS }, (_, i) => (
              <span
                key={i}
                className={cn(
                  'w-[3px] shrink-0 origin-center rounded-full',
                  state === 'recording' ? 'animate-wave bg-forest-600' : 'bg-ink-300',
                )}
                style={{ height: `${30 + ((i * 47) % 70)}%`, animationDelay: `${(i % 9) * 0.08}s` }}
              />
            ))}
          </div>
        )}

        {state === 'recorded' ? (
          <button
            type="button"
            onClick={reset}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-cream-200"
            aria-label="Supprimer la note vocale"
          >
            <Trash2 className="size-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={state === 'recording' ? stop : start}
            className={cn(
              'grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition',
              state === 'recording' ? 'bg-red-500 text-white' : 'bg-sun-400 text-forest-900 hover:bg-sun-300',
            )}
            aria-label={state === 'recording' ? 'Arrêter l’enregistrement' : 'Enregistrer une note vocale'}
          >
            {state === 'recording' ? <Square className="size-3.5" fill="currentColor" /> : <Mic className="size-4" />}
          </button>
        )}
      </div>
      {state === 'error' && <p className="mt-1.5 text-xs text-red-600">Micro indisponible. Autorisez l’accès au micro puis réessayez.</p>}
      <p className="sr-only" aria-live="polite">
        {state === 'recording' ? 'Enregistrement en cours' : state === 'recorded' ? 'Note vocale enregistrée' : ''}
      </p>
    </div>
  )
}
