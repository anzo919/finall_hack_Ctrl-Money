import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Lock, Phone } from 'lucide-react'
import { Alert, Button, Card, CardHeader, Input } from '../../components'
import { homeFor, useAuth } from '../../context/AuthContext'
import { apiError } from '../../lib/api'
import { PublicHeader } from './PublicHeader'

const DEMO = [
  ['22111222', 'Sarah', 'Particulière, Kairouan'],
  ['98765432', 'Ahmed', 'Particulier · label garant'],
  ['70000001', 'Leila', 'Agent Enda Tamweel'],
  ['70000003', 'Sami', 'Back-office Enda (paiement)'],
  ['71000001', 'Association', 'Organisation caritative'],
]

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const user = await login(phone, password)
      navigate(location.state?.from ?? homeFor(user.role), { replace: true })
    } catch (err) {
      setError(err.response?.status === 401 ? 'Numéro ou mot de passe incorrect.' : apiError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto grid max-w-4xl gap-5 px-4 pb-10 sm:px-6 md:grid-cols-[1fr_minmax(0,18rem)]">
        <Card>
          <CardHeader title="Se connecter" subtitle="Avec le numéro de téléphone lié à votre compte" />
          <form className="space-y-3" onSubmit={submit}>
            {error && <Alert tone="error">{error}</Alert>}
            <Input label="Téléphone" icon={Phone} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            <Input label="Mot de passe" icon={Lock} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <Button type="submit" fullWidth disabled={loading}>{loading ? 'Connexion…' : 'Se connecter'}</Button>
          </form>
          <p className="mt-4 text-center text-sm text-ink-700">
            Pas encore de compte ? <Link to="/register" className="font-semibold text-forest-700 hover:underline">Créer un compte</Link>
          </p>
        </Card>
        <Card tone="sun" aria-labelledby="demo-title">
          <h2 id="demo-title" className="font-bold text-ink-900">Comptes de démonstration</h2>
          <p className="mt-1 text-xs text-ink-700">Mot de passe : <strong>demo1234</strong></p>
          <ul className="mt-3 space-y-2">
            {DEMO.map(([p, name, role]) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => {
                    setPhone(p)
                    setPassword('demo1234')
                  }}
                  className="w-full cursor-pointer rounded-xl bg-white/80 px-3 py-2 text-start text-sm transition hover:bg-white"
                >
                  <span className="font-semibold text-ink-900">{name}</span> <span className="text-ink-500">· {role}</span>
                  <span className="block text-xs text-ink-400 tabular-nums">{p}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </main>
    </div>
  )
}
