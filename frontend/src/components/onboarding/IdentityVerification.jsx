import { useRef, useState } from 'react'
import { Camera, RefreshCw } from 'lucide-react'
import { Button, Card, CardHeader } from '../ui'
import { IdScanIllustration } from '../illustrations'

/**
 * CIN capture step. Opens the camera on mobile (capture="environment"),
 * shows a preview, then calls `onValidate(file)`.
 */
export function IdentityVerification({ onValidate, loading = false, verified = false }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)

  const pick = (f) => {
    if (!f) return
    if (preview) URL.revokeObjectURL(preview)
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  return (
    <Card className="flex flex-col">
      <CardHeader title="Vérification d'identité" subtitle="Confirmez votre identité pour plus de sécurité" />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="group relative mx-auto grid aspect-[4/3] w-full max-w-xs cursor-pointer place-items-center overflow-hidden rounded-2xl bg-cream-100 transition hover:bg-cream-200"
        aria-label={file ? 'Reprendre la photo de la carte' : 'Photographier votre carte d’identité'}
      >
        {preview ? (
          <img src={preview} alt="Aperçu de la carte d’identité" className="size-full object-cover" />
        ) : (
          <IdScanIllustration className="w-4/5" />
        )}
        <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-white text-forest-700 shadow-card">
          {file ? <RefreshCw className="size-4" /> : <Camera className="size-4" />}
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <p className="mt-3 text-center text-xs text-ink-500">Placez votre CIN dans le cadre, recto visible.</p>
      <div className="mt-auto flex justify-center pt-5">
        {verified && !file ? (
          <p className="rounded-full bg-leaf-100 px-4 py-2 text-sm font-semibold text-forest-800">Identité vérifiée ✓</p>
        ) : (
          <Button variant="secondary" className="min-w-36" disabled={!file || loading} onClick={() => onValidate?.(file)}>
            {loading ? 'Envoi…' : 'Valider'}
          </Button>
        )}
      </div>
    </Card>
  )
}
