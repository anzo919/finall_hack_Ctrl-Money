import { CircleCheck, History } from 'lucide-react'
import { Card, CardHeader, Timeline } from '../ui'

export function ActivityHistory({ steps, note, title = 'Historique & Activité' }) {
  return (
    <Card>
      <CardHeader icon={History} title={title} />
      <Timeline steps={steps} />
      {note && (
        <p className="mt-5 flex items-start gap-3 rounded-2xl bg-leaf-100 p-4 text-sm font-medium text-ink-900">
          <CircleCheck className="size-5 shrink-0 text-forest-600" aria-hidden />
          {note}
        </p>
      )}
    </Card>
  )
}
