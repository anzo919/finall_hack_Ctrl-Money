import { useId, useRef, useState } from 'react'
import { CloudUpload, FileText, X } from 'lucide-react'
import { cn } from '../../lib/cn'

const prettySize = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} Mo` : `${Math.max(1, Math.round(b / 1e3))} Ko`)

/**
 * Drag-and-drop + click-to-pick file area.
 * Controlled: pass `files` and `onChange(files)`.
 */
export function FileDropzone({ files = [], onChange, accept = '.pdf,.jpg,.jpeg,.png', multiple = true, hint = 'PDF, JPG, PNG' }) {
  const inputRef = useRef(null)
  const id = useId()
  const [over, setOver] = useState(false)

  const add = (list) => {
    const incoming = Array.from(list ?? [])
    if (!incoming.length) return
    onChange?.(multiple ? [...files, ...incoming] : incoming.slice(0, 1))
  }

  return (
    <div>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          add(e.dataTransfer.files)
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition',
          over ? 'border-sun-400 bg-sun-50' : 'border-ink-200 bg-cream-50 hover:border-sun-300 hover:bg-sun-50/50',
        )}
      >
        <CloudUpload className="size-10 text-forest-700" strokeWidth={1.6} aria-hidden />
        <span className="mt-2 text-sm font-semibold text-ink-900">Glissez vos fichiers ici</span>
        <span className="text-sm text-ink-700">ou cliquez / prenez une photo</span>
        <span className="mt-1 text-xs text-ink-400">{hint}</span>
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="sr-only"
          onChange={(e) => add(e.target.files)}
        />
      </label>

      {files.length > 0 && (
        <ul className="mt-3 space-y-2">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-3 rounded-xl bg-cream-50 px-3 py-2 text-sm">
              <FileText className="size-4 shrink-0 text-forest-700" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-xs text-ink-400">{prettySize(f.size)}</span>
              <button
                type="button"
                onClick={() => onChange?.(files.filter((_, j) => j !== i))}
                className="grid size-7 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-cream-200"
                aria-label={`Retirer ${f.name}`}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
