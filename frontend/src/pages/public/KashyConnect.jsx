import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Info, Loader2, Wallet } from 'lucide-react'
import { Alert, Button, Card, CardHeader, KashyLogo, KashyMark, Loading } from '../../components'
import { homeFor, useAuth } from '../../context/AuthContext'
import api, { apiError } from '../../lib/api'
import { formatPhone } from '../../lib/format'
import { PublicHeader } from './PublicHeader'

const NEXT = { borrower: '/app/onboarding', org: '/org' }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** What Tamweel+ asks of the wallet, shown on both sides of the redirect. */
const ACCESS = [
  'Voir votre solde et vos mouvements, pour votre score',
  'Recevoir les crédits accordés sur votre portefeuille',
  'Prélever vos échéances et vos dons, toujours avec votre accord',
]

/**
 * Right after sign-up: every account runs on a Kashy wallet, so it is created or linked here.
 * DEMO: there is no Kashy API yet, so the "redirect" lands on a simulated Kashy consent screen
 * (clearly marked) and comes back. The real flow sends the person to Kashy and back with a token.
 */
export function KashyConnect() {
  const { user, loading, refreshUser } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState('intro') // intro → redirect → kashy → back
  const [create, setCreate] = useState(false)
  const [error, setError] = useState('')

  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  if (!user.wallet) return <Navigate to={homeFor(user.role)} replace />
  const done = user.wallet.status === 'linked'

  const go = async (newWallet) => {
    setCreate(newWallet)
    setError('')
    setStep('redirect')
    await wait(1100)
    setStep('kashy')
  }

  const authorize = async () => {
    setStep('back')
    try {
      await api.post('/profile/kashy/connect/', { create })
      await wait(900)
      await refreshUser()
      navigate(NEXT[user.role] ?? homeFor(user.role), { replace: true })
    } catch (e) {
      setError(apiError(e))
      setStep('intro')
    }
  }

  if (step === 'kashy') {
    return (
      <div className="min-h-dvh bg-[#0a1527] px-4 py-6 text-[#f4f7ee] sm:py-10">
        <div className="mx-auto max-w-md">
          <p className="mb-6 flex items-start gap-2 rounded-xl border border-[#c2f000]/40 bg-[#c2f000]/10 px-3 py-2 text-xs text-[#e6f5a3]">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            Simulation pour la démo : ceci n’est pas le vrai site Kashy, aucune donnée n’y est envoyée.
          </p>
          <KashyLogo wordClassName="h-6 text-[#f4f7ee]" />
          <h1 className="mt-8 text-2xl font-extrabold tracking-tight">
            {create ? 'Créer votre portefeuille Kashy' : 'Autoriser Tamweel+'}
          </h1>
          <p className="mt-2 text-sm text-[#f4f7ee]/75">
            {create
              ? <>Un portefeuille va être ouvert pour le <strong className="text-[#f4f7ee]">+216 {formatPhone(user.phone)}</strong> et lié à Tamweel+.</>
              : <>Tamweel+ demande l’accès au portefeuille du <strong className="text-[#f4f7ee]">+216 {formatPhone(user.phone)}</strong>.</>}
          </p>
          <ul className="mt-6 space-y-3 rounded-2xl bg-white/5 p-4 text-sm">
            {ACCESS.map((a) => (
              <li key={a} className="flex gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-[#c2f000]" aria-hidden /> {a}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={authorize}
            className="mt-8 w-full cursor-pointer rounded-full bg-[#c2f000] px-5 py-3 text-sm font-bold text-[#0a1527] transition hover:brightness-95 active:scale-[0.98]"
          >
            {create ? 'Créer et autoriser' : 'Autoriser'}
          </button>
          <button
            type="button"
            onClick={() => setStep('intro')}
            className="mt-3 w-full cursor-pointer rounded-full px-5 py-3 text-sm font-semibold text-[#f4f7ee]/80 hover:text-[#f4f7ee]"
          >
            Refuser et revenir à Tamweel+
          </button>
        </div>
      </div>
    )
  }

  if (step === 'redirect' || step === 'back') {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#0a1527] px-4 text-[#f4f7ee]">
        <div className="flex flex-col items-center gap-4 text-center" aria-live="polite">
          <KashyMark className="size-14" />
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {step === 'redirect' ? 'Redirection vers Kashy…' : 'Retour vers Tamweel+…'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto max-w-lg px-4 pb-10 sm:px-6">
        <Card>
          <CardHeader
            icon={Wallet}
            title="Votre portefeuille Kashy"
            subtitle="Tamweel+ fonctionne avec Kashy : vos crédits y sont versés, vos remboursements en partent, et son historique renforce votre score."
          />
          {error && <Alert tone="error" className="mb-4">{error}</Alert>}
          {done ? (
            <div className="space-y-4">
              <Alert tone="success">Portefeuille {user.wallet.wallet_id} lié à votre compte.</Alert>
              <Button fullWidth rightIcon={ArrowRight} onClick={() => navigate(homeFor(user.role), { replace: true })}>Continuer</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => go(false)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-[#0a1527] p-4 text-start text-[#f4f7ee] transition hover:brightness-110"
              >
                <KashyMark />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">J’ai déjà Kashy</span>
                  <span className="block text-xs text-[#f4f7ee]/70">Lier mon portefeuille du +216 {formatPhone(user.phone)}</span>
                </span>
                <ArrowRight className="size-4 text-[#c2f000]" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(true)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border-2 border-cream-300 bg-white p-4 text-start transition hover:border-forest-600"
              >
                <KashyMark />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-ink-900">Je n’ai pas encore Kashy</span>
                  <span className="block text-xs text-ink-500">Créer un portefeuille gratuit avec ce numéro</span>
                </span>
                <ArrowRight className="size-4 text-forest-700" aria-hidden />
              </button>
              <p className="pt-2 text-center text-xs text-ink-500">Vous serez redirigé vers Kashy puis ramené ici. Tamweel+ ne voit jamais votre code Kashy.</p>
            </div>
          )}
        </Card>
      </main>
    </div>
  )
}
