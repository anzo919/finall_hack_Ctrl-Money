import { Card, CheckItem, ProgressBar, ScoreRing, Avatar, Badge } from '../ui'
import { GrowthIllustration } from '../illustrations'

const level = (s) => (s >= 80 ? 'Excellent' : s >= 60 ? 'Bon' : s >= 40 ? 'Moyen' : 'À construire')

/**
 * Home summary: greeting + trust score on the green panel,
 * profile completion and the next actions that would raise the score.
 */
export function DashboardOverview({ user, steps }) {
  return (
    <Card padded={false} className="grid sm:grid-cols-[minmax(0,13rem)_1fr]">
      <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-forest-700 to-forest-900 p-6 text-center text-white">
        <Avatar src={user.avatar} name={user.name} size={72} ring />
        <div>
          <p className="text-lg font-bold">Bonjour {user.firstName} !</p>
          <p className="text-xs text-white/70">Votre score de confiance</p>
        </div>
        <ScoreRing value={user.score} theme="dark" size={112} label={`Score de confiance ${user.score} sur 100`} />
        <Badge variant="sun">{level(user.score)}</Badge>
      </div>

      <div className="flex flex-col">
        <div className="bg-gradient-to-br from-sun-200 to-sun-100 p-6">
          <p className="text-sm font-semibold text-forest-900">Votre profil est complet à</p>
          <p className="text-4xl font-extrabold text-sun-700">{user.completion}%</p>
          <ProgressBar value={user.completion} className="mt-3 bg-white/70" label="Complétion du profil" />
        </div>
        <div className="relative flex-1 p-6">
          <p className="mb-3 text-sm font-bold text-ink-900">Prochaines étapes :</p>
          <ul className="relative z-10 space-y-2.5">
            {steps.map((s) => (
              <CheckItem key={s.label} done={s.done}>
                {s.label}
              </CheckItem>
            ))}
          </ul>
          <GrowthIllustration className="pointer-events-none mt-3 ml-auto block w-24" />
        </div>
      </div>
    </Card>
  )
}
