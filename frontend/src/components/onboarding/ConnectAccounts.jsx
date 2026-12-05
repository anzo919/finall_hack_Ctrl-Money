import { ArrowRight, Check } from 'lucide-react'
import { Badge, Button, Card, CardHeader } from '../ui'
import { BankIllustration, ShieldIllustration, WalletPhoneIllustration } from '../illustrations'

function SourceTile({ illustration, title, subtitle, connected, pending, onConnect }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-cream-200 bg-cream-50 p-4 text-center">
      {illustration}
      <p className="mt-3 text-sm font-bold text-ink-900">{title}</p>
      <p className="text-xs text-ink-500">{subtitle}</p>
      {pending ? (
        <Badge className="mt-3" variant="sun" size="md">
          Vérification…
        </Badge>
      ) : connected ? (
        <Badge className="mt-3" icon={Check} size="md">
          Connecté
        </Badge>
      ) : (
        <Button variant="secondary" size="sm" fullWidth className="mt-3" onClick={onConnect}>
          Se connecter
        </Button>
      )}
    </div>
  )
}

/** Links the Kashy wallet and (optionally) a bank account — the two digital sources of the score. */
export function ConnectAccounts({ bankConnected = false, bankPending = false, kashyConnected = false, onConnectBank, onConnectKashy, onNoBank }) {
  return (
    <Card>
      <CardHeader
        title="Connectez vos comptes"
        subtitle="Enrichissez votre profil financier en liant vos comptes"
        aside={<ShieldIllustration className="size-12" />}
      />
      <div className="grid grid-cols-2 gap-3">
        <SourceTile
          illustration={<BankIllustration className="size-12" />}
          title="Compte bancaire"
          subtitle="(Par autorisation sécurisée)"
          connected={bankConnected}
          pending={bankPending}
          onConnect={onConnectBank}
        />
        <SourceTile
          illustration={<WalletPhoneIllustration className="size-12" />}
          title="Kashy"
          subtitle="(Portefeuille mobile)"
          connected={kashyConnected}
          onConnect={onConnectKashy}
        />
      </div>
      <button type="button" onClick={onNoBank} className="mx-auto mt-4 block cursor-pointer text-center text-xs">
        <span className="font-semibold text-ink-900 underline underline-offset-2">Je n’ai pas de compte bancaire ?</span>
        <span className="mt-0.5 flex items-center justify-center gap-1 text-sun-700">
          Ajoutez vos documents, notre IA s’en charge <ArrowRight className="size-3" aria-hidden />
        </span>
      </button>
    </Card>
  )
}
