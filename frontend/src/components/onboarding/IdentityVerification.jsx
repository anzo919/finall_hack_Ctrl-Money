import { useEffect, useRef, useState } from 'react'
import { Camera, Check, ImageUp, RefreshCw, Repeat2, Send, Trash2 } from 'lucide-react'
import { Button, Card, CardHeader, ProgressBar } from '../ui'
import { IdScanIllustration } from '../illustrations'
import { CameraCapture } from './CameraCapture'
import { canUseCamera } from '../../lib/camera'
import { cn } from '../../lib/cn'

const EMPTY = [null, null]

/**
 * CIN capture in two steps: one face, then the other, in any order.
 * Each face comes from the camera (capture="environment" on mobile) or from the device.
 * Once both are in, each can be replaced or deleted on its own,
 * then `onValidate([file1, file2])` sends them.
 */
export function IdentityVerification({ onValidate, loading = false, verified = false }) {
  const cameraRef = useRef(null)
  const uploadRef = useRef(null)
  const [sides, setSides] = useState(EMPTY)
  const [target, setTarget] = useState(null)
  const [error, setError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)

  // Free the preview URLs when the step unmounts.
  const urls = useRef([])
  useEffect(() => {
    urls.current = sides.map((s) => s?.url)
  }, [sides])
  useEffect(() => () => urls.current.forEach((u) => u && URL.revokeObjectURL(u)), [])

  const count = sides.filter(Boolean).length
  const done = count === 2
  const nextSlot = sides.findIndex((s) => !s)

  const open = (ref, slot) => {
    setTarget(slot)
    ref.current?.click()
  }

  // Live camera when the browser allows it; otherwise the native picker (capture="environment").
  const openCamera = (slot) => {
    if (!canUseCamera()) return open(cameraRef, slot)
    setTarget(slot)
    setCameraOpen(true)
  }

  const add = (f, slot) => {
    if (!f.type.startsWith('image/')) {
      setError('Choisissez une image (photo ou capture de votre carte).')
      return
    }
    setError('')
    setSides((cur) => {
      const next = [...cur]
      if (next[slot]) URL.revokeObjectURL(next[slot].url)
      next[slot] = { file: f, url: URL.createObjectURL(f) }
      return next
    })
    setTarget(null)
  }

  const pick = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) add(f, target ?? nextSlot)
  }

  const remove = (slot) =>
    setSides((cur) => {
      const next = [...cur]
      if (next[slot]) URL.revokeObjectURL(next[slot].url)
      next[slot] = null
      return next
    })

  return (
    <Card className="flex flex-col">
      <CardHeader title="Vérification d'identité" subtitle="Photographiez les deux faces de votre CIN, dans l'ordre que vous voulez." />

      {verified && count === 0 && (
        <p className="mb-5 flex items-center gap-2 rounded-2xl bg-leaf-100 px-4 py-3 text-sm font-semibold text-forest-800">
          <Check className="size-4 shrink-0" aria-hidden /> Identité vérifiée. Vous pouvez envoyer de nouvelles photos si besoin.
        </p>
      )}

      <div className="mb-5">
        <div className="mb-2 flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold text-ink-900">
            {done ? 'Les deux faces sont prêtes' : count === 0 ? 'Première face' : 'Seconde face'}
          </span>
          <span className="shrink-0 rounded-full bg-leaf-100 px-2.5 py-0.5 text-xs font-bold text-forest-800" aria-live="polite">
            {done ? 2 : count + 1}/2
          </span>
        </div>
        <ProgressBar value={count} max={2} tone="leaf" label="Progression de la capture" />
      </div>

      {done ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {sides.map((s, i) => (
            <figure key={i} className="flex flex-col gap-3">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-cream-200 bg-cream-100">
                <img src={s.url} alt={`Aperçu de la face ${i + 1} de la CIN`} className="size-full object-cover" />
                <span className="absolute top-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-forest-800 shadow-card">
                  Face {i + 1}
                </span>
              </div>
              <figcaption className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1" leftIcon={RefreshCw} onClick={() => openCamera(i)} disabled={loading}>
                  Remplacer
                </Button>
                <Button variant="danger" size="sm" className="flex-1" leftIcon={Trash2} onClick={() => remove(i)} disabled={loading}>
                  Supprimer
                </Button>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <>
          <div className="relative mx-auto grid aspect-[4/3] w-full max-w-xs place-items-center overflow-hidden rounded-2xl bg-cream-100">
            <IdScanIllustration className={cn('w-4/5 transition-transform duration-500', count === 1 && '[transform:rotateY(180deg)]')} />
            {count === 1 && (
              <span className="absolute top-3 left-3 grid size-9 place-items-center rounded-full bg-white text-forest-700 shadow-card">
                <Repeat2 className="size-4" aria-hidden />
              </span>
            )}
            {sides.map((s, i) =>
              s ? (
                <img
                  key={i}
                  src={s.url}
                  alt="Face déjà enregistrée"
                  className="absolute right-3 bottom-3 h-14 w-20 rounded-lg border-2 border-white object-cover shadow-card"
                />
              ) : null,
            )}
          </div>
          <p className="mt-3 text-center text-sm font-semibold text-ink-900" aria-live="polite">
            {count === 0 ? 'Placez une face de votre CIN dans le cadre.' : 'Retournez votre carte et capturez l’autre face.'}
          </p>
          <p className="mt-1 text-center text-xs text-ink-500">Bonne lumière, carte bien à plat, texte lisible.</p>
          <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
            <Button variant="secondary" leftIcon={Camera} onClick={() => openCamera(nextSlot)}>
              Prendre une photo
            </Button>
            <Button variant="outline" leftIcon={ImageUp} onClick={() => open(uploadRef, nextSlot)}>
              Importer une image
            </Button>
          </div>
        </>
      )}

      {error && <p className="mt-3 text-center text-sm text-red-700" role="alert">{error}</p>}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
      <input ref={uploadRef} type="file" accept="image/*" className="hidden" onChange={pick} />
      {cameraOpen && (
        <CameraCapture
          onClose={() => setCameraOpen(false)}
          title={target !== null && sides[target] ? `Reprendre la face ${target + 1}` : `Face ${count + 1}/2`}
          hint={count === 0 ? 'Placez une face de votre CIN dans le cadre.' : 'Placez l’autre face de votre CIN dans le cadre.'}
          onCapture={(f) => {
            setCameraOpen(false)
            add(f, target ?? nextSlot)
          }}
          onUpload={() => {
            setCameraOpen(false)
            uploadRef.current?.click()
          }}
        />
      )}

      {done && (
        <div className="mt-6 flex justify-center">
          <Button
            leftIcon={Send}
            className="w-full sm:w-auto sm:min-w-56"
            disabled={loading}
            onClick={() => onValidate?.(sides.map((s) => s.file))}
          >
            {loading ? 'Envoi…' : 'Envoyer mes documents'}
          </Button>
        </div>
      )}
    </Card>
  )
}
