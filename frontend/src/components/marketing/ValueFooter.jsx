import { Handshake, ShieldCheck, TrendingUp } from 'lucide-react'
import { Logo, TunisiaScene } from '../illustrations'

const values = [
  { icon: ShieldCheck, title: 'Sécurité', text: 'Vos données sont protégées' },
  { icon: Handshake, title: 'Confiance', text: 'Un accompagnement fiable' },
  { icon: TrendingUp, title: 'Inclusion financière', text: 'Pour un avenir meilleur' },
]

export function ValueFooter() {
  return (
    <footer className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-r from-cream-50 via-sun-50 to-sun-100 px-6 py-8 shadow-card sm:px-10">
      <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[auto_1fr_auto]">
        <Logo size="lg" />
        <ul className="grid gap-5 sm:grid-cols-3">
          {values.map(({ icon: Icon, title, text }) => (
            <li key={title} className="text-center">
              <Icon className="mx-auto size-8 text-forest-700" strokeWidth={1.8} aria-hidden />
              <p className="mt-2 font-bold text-ink-900">{title}</p>
              <p className="text-xs text-ink-700">{text}</p>
            </li>
          ))}
        </ul>
        <p className="-rotate-6 text-center font-script text-3xl leading-tight text-ink-900 sm:text-4xl lg:pr-40">
          Ensemble,
          <br />
          réalisons vos projets !
        </p>
      </div>
      <TunisiaScene className="pointer-events-none absolute -right-8 -bottom-4 -z-0 hidden h-[140%] lg:block" />
    </footer>
  )
}
