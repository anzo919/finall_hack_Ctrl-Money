import { Card, CardHeader, Timeline } from '../ui'
import { DocumentsIllustration } from '../illustrations'

export function RequestTracker({ steps, title = 'Suivi de votre demande', subtitle = 'Restez informé à chaque étape' }) {
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} />
      <div className="relative">
        <Timeline steps={steps} />
        <DocumentsIllustration className="pointer-events-none absolute right-0 bottom-0 hidden w-24 opacity-90 sm:block" />
      </div>
    </Card>
  )
}
