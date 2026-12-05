import { useNavigate } from 'react-router-dom'
import { FileText, HandHeart, ShieldCheck, Wallet } from 'lucide-react'
import { Card, Hero, IconTile, ValueFooter } from '../../components'
import { PublicHeader } from './PublicHeader'

const STEPS = [
  { icon: Wallet, title: 'Connectez Kashy', text: 'Vos paiements mobiles deviennent un historique financier.' },
  { icon: FileText, title: 'Photographiez vos papiers', text: 'Factures, reçus, bilans : notre IA les lit et les organise.' },
  { icon: ShieldCheck, title: 'Faites-vous garantir', text: 'Un garant ou un groupe de confiance renforce votre dossier.' },
  { icon: HandHeart, title: 'Obtenez un financement', text: 'Les institutions reçoivent un dossier complet. Le fonds solidaire aide les autres.' },
]

export function Landing() {
  const navigate = useNavigate()
  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto max-w-6xl space-y-10 px-4 pb-10 sm:px-6">
        <Hero onStart={() => navigate('/register')} />
        <section aria-labelledby="how" className="space-y-4">
          <h2 id="how" className="text-2xl font-extrabold tracking-tight text-forest-900">Comment ça marche</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <Card className="h-full">
                  <div className="flex items-center gap-3">
                    <IconTile icon={s.icon} tone={i % 2 ? 'leaf' : 'sun'} />
                    <span className="text-sm font-bold text-ink-400">Étape {i + 1}</span>
                  </div>
                  <p className="mt-3 font-bold text-ink-900">{s.title}</p>
                  <p className="mt-1 text-sm text-ink-700">{s.text}</p>
                </Card>
              </li>
            ))}
          </ol>
        </section>
        <ValueFooter />
      </main>
    </div>
  )
}
