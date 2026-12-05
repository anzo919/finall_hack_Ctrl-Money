import { useEffect, useRef, useState } from 'react'
import { Camera, ImageUp, SwitchCamera } from 'lucide-react'
import { Button, Modal, Spinner } from '../ui'

const ERRORS = {
  NotAllowedError: 'L’accès à la caméra a été refusé. Autorisez-le dans votre navigateur, ou importez une image.',
  NotFoundError: 'Aucune caméra n’a été trouvée sur cet appareil. Importez plutôt une image.',
  NotReadableError: 'La caméra est utilisée par une autre application. Fermez-la puis réessayez.',
}

/**
 * Live camera view in a dialog. Uses the rear camera when there is one,
 * and returns the shot as a JPEG `File` through `onCapture`.
 * `onUpload` switches to the file picker. Mount it only while it is shown.
 */
export function CameraCapture({ onClose, onCapture, onUpload, title = 'Prendre une photo', hint }) {
  const videoRef = useRef(null)
  const [facing, setFacing] = useState('environment')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [multiple, setMultiple] = useState(false)

  useEffect(() => {
    let stream
    let cancelled = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(async (s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream = s
        const video = videoRef.current
        if (video) {
          video.srcObject = s
          await video.play().catch(() => {})
        }
        setReady(true)
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [])
        if (!cancelled) setMultiple(devices.filter((d) => d.kind === 'videoinput').length > 1)
      })
      .catch((e) => !cancelled && setError(ERRORS[e?.name] || 'Impossible d’ouvrir la caméra. Importez plutôt une image.'))
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [facing])

  const shoot = () => {
    const video = videoRef.current
    if (!video?.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    canvas.toBlob((blob) => blob && onCapture?.(new File([blob], `cin-${Date.now()}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', 0.92)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        error ? (
          <Button variant="secondary" leftIcon={ImageUp} onClick={onUpload}>Importer une image</Button>
        ) : (
          <>
            {multiple && (
              <Button variant="outline" leftIcon={SwitchCamera} aria-label="Changer de caméra" onClick={() => {
                setReady(false)
                setFacing((f) => (f === 'environment' ? 'user' : 'environment'))
              }}>
                Changer de caméra
              </Button>
            )}
            <Button leftIcon={Camera} disabled={!ready} onClick={shoot}>Capturer</Button>
          </>
        )
      }
    >
      {error ? (
        <p className="rounded-2xl bg-sun-50 px-4 py-3 text-sm text-ink-700" role="alert">{error}</p>
      ) : (
        <>
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-forest-950">
            <video ref={videoRef} playsInline muted className="size-full object-cover" aria-label="Aperçu de la caméra" />
            {!ready && (
              <div className="absolute inset-0 grid place-items-center">
                <Spinner className="text-white" label="Ouverture de la caméra…" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-[12%] rounded-xl border-2 border-dashed border-white/80" aria-hidden />
          </div>
          {hint && <p className="mt-3 text-center text-sm font-semibold text-ink-900">{hint}</p>}
          <p className="mt-1 text-center text-xs text-ink-500">
            Vous préférez un fichier ?{' '}
            <button type="button" onClick={onUpload} className="cursor-pointer font-semibold text-forest-700 underline underline-offset-2">
              Importer une image
            </button>
          </p>
        </>
      )}
    </Modal>
  )
}
