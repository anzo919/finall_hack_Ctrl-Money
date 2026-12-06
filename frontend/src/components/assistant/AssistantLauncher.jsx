import { Sparkles } from 'lucide-react'
import { cn } from '../../lib/cn'

/** Floating button that opens the assistant, bottom right on every page. */
export function AssistantLauncher({ onClick, hidden, label = 'Assistant' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Ouvrir l’assistant"
      className={cn(
        'fixed end-4 bottom-4 z-40 inline-flex h-13 cursor-pointer items-center gap-2 rounded-full bg-forest-800 px-4 font-semibold text-white shadow-lift transition hover:bg-forest-700 sm:end-6 sm:bottom-6',
        hidden && 'pointer-events-none scale-90 opacity-0',
      )}
    >
      <Sparkles className="size-5 text-sun-300" aria-hidden />
      <span className="text-sm">{label}</span>
    </button>
  )
}
