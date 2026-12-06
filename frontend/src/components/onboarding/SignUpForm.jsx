import { useState } from 'react'
import { CreditCard, Lock, Mail, Phone, User } from 'lucide-react'
import { Alert, Button, Card, CardHeader, Checkbox, Input, Select } from '../ui'
import { REGIONS } from '../../lib/constants'


/** Two kinds of account. Being a garant is a label a person asks for later, from their own account. */
const ROLES = [
  { value: 'borrower', label: 'Particulier' },
  { value: 'org', label: 'Organisation caritative' },
]

/**
 * Account creation. Calls `onSubmit(values)`; pass `errors` (field → message) and `error` from the API.
 */
export function SignUpForm({ onSubmit, loading = false, errors = {}, error, footer }) {
  const [accepted, setAccepted] = useState(false)

  return (
    <Card>
      <CardHeader title="Créer un compte" subtitle="Rejoignez Tamweel+ dès aujourd'hui" />
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          const values = Object.fromEntries(new FormData(e.currentTarget))
          delete values.terms
          onSubmit?.(values)
        }}
      >
        {error && <Alert tone="error">{error}</Alert>}
        <Select name="role" label="Type de compte" options={ROLES} defaultValue="borrower" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input name="last_name" label="Nom" icon={User} autoComplete="family-name" required error={errors.last_name} />
          <Input name="first_name" label="Prénom" icon={User} autoComplete="given-name" required error={errors.first_name} />
        </div>
        <Input name="cin" label="CIN" icon={CreditCard} inputMode="numeric" pattern="[0-9]{8}" maxLength={8} title="8 chiffres" required error={errors.cin} />
        <Input name="phone" label="Téléphone" placeholder="Téléphone (lié à Kashy)" icon={Phone} type="tel" autoComplete="tel" required error={errors.phone} />
        <Input name="email" label="E-mail (facultatif)" placeholder="E-mail (facultatif)" icon={Mail} type="email" autoComplete="email" error={errors.email} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select name="region" label="Gouvernorat" options={REGIONS} placeholder="Choisir…" required error={errors.region} />
          <Input name="activity" label="Activité" placeholder="Ex. artisane, épicier…" showLabel error={errors.activity} />
        </div>
        <Input name="password" label="Mot de passe" placeholder="Mot de passe (8 caractères min.)" icon={Lock} type="password" autoComplete="new-password" minLength={8} required error={errors.password} />
        <Checkbox
          name="terms"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          label={<>J’accepte les <span className="font-semibold text-forest-700">conditions d’utilisation</span> et le partage de mon dossier avec les institutions que je choisis</>}
        />
        <Button type="submit" fullWidth disabled={!accepted || loading}>
          {loading ? 'Création…' : 'Créer mon compte'}
        </Button>
      </form>
      {footer && <div className="mt-4 text-center text-sm text-ink-700">{footer}</div>}
    </Card>
  )
}
