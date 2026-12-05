import { ArrowRight } from 'lucide-react'
import { Button } from '../ui'
import { Logo, TunisiaScene } from '../illustrations'

export function Hero({ onStart }) {
  return (
    <section className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-cream-50 via-cream-100 to-sun-100 p-6 shadow-card sm:p-8 lg:p-10">
      <div className="relative z-10 max-w-md sm:max-w-[58%] lg:max-w-[52%]">
        <Logo />
        <h1 className="mt-8 text-3xl leading-tight font-extrabold tracking-tight text-forest-900 sm:text-4xl 2xl:text-[2.6rem]">
          Votre partenaire pour financer vos projets <span className="text-sun-500">en Tunisie</span>
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-ink-700 sm:text-base">
          Créez votre profil, découvrez les meilleures opportunités de financement et développez votre activité en toute confiance.
        </p>
        <Button className="mt-6" size="lg" rightIcon={ArrowRight} onClick={onStart}>
          Commencer
        </Button>
      </div>
      <TunisiaScene className="pointer-events-none absolute right-0 bottom-0 -z-0 w-[70%] opacity-25 sm:w-[48%] sm:opacity-100" />
    </section>
  )
}
