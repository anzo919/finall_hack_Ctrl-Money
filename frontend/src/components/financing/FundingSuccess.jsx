import { Button, Card } from '../ui'
import { SuccessIllustration } from '../illustrations'
import { formatTND } from '../../lib/format'

export function FundingSuccess({ amount, onOpenWallet }) {
  return (
    <Card className="flex flex-col items-center justify-center text-center" role="status">
      <SuccessIllustration className="w-40" />
      <h3 className="mt-2 text-2xl font-extrabold text-ink-900">Félicitations !</h3>
      <p className="mt-1 font-semibold text-ink-900">Votre financement a été approuvé 🎉</p>
      <p className="mt-3 max-w-xs text-sm text-ink-700">
        Le montant de <strong>{formatTND(amount)}</strong> a été transféré vers votre portefeuille Kashy.
      </p>
      <Button className="mt-5" onClick={onOpenWallet}>
        Voir mon portefeuille
      </Button>
    </Card>
  )
}
