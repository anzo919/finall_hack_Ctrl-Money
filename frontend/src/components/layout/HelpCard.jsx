import { Button } from '../ui'
import { HeadsetIllustration } from '../illustrations'

export function HelpCard({ onContact }) {
  return (
    <div className="rounded-3xl bg-cream-50 p-4 text-center text-ink-900 shadow-card">
      <HeadsetIllustration className="mx-auto size-12" />
      <p className="mt-2 font-bold">Besoin d’aide ?</p>
      <p className="mt-0.5 text-xs text-ink-500">Notre équipe est là pour vous.</p>
      <Button size="sm" className="mt-3" onClick={onContact}>
        Contactez-nous
      </Button>
    </div>
  )
}
