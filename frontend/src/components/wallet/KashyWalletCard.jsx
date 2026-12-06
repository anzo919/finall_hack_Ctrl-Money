import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff, ExternalLink } from 'lucide-react'
import { KashyLogo } from '../illustrations'
import { cn } from '../../lib/cn'

const NBSP = ' '
const money = (n) =>
  `${Number(n ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).replace(/[\s  ]/g, NBSP)}${NBSP}DT`
const when = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

/**
 * The person's Kashy wallet on the home page: balance and latest movements, in Kashy's colours.
 * `wallet` is the /wallet/ payload. Movements made by Tamweel+ (loan paid in, instalment, donation) are marked.
 */
export function KashyWalletCard({ wallet, limit = 4, className }) {
  const [hidden, setHidden] = useState(false)
  if (!wallet || wallet.status !== 'linked') return null
  const movements = wallet.movements.slice(0, limit)

  return (
    <section aria-label="Mon portefeuille Kashy" className={cn('overflow-hidden rounded-[var(--radius-card)] bg-[#0a1527] text-[#f4f7ee] shadow-card', className)}>
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <KashyLogo markClassName="size-8" wordClassName="h-[18px] text-[#f4f7ee]" />
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#f4f7ee]/80">{wallet.wallet_id}</span>
        </div>
        <p className="mt-5 text-xs font-medium text-[#f4f7ee]/70">Solde disponible</p>
        <div className="mt-1 flex items-center gap-2">
          <p className="text-3xl font-extrabold tracking-tight tabular-nums">{hidden ? '•••••• DT' : money(wallet.balance)}</p>
          <button type="button" onClick={() => setHidden((h) => !h)} className="cursor-pointer rounded-full p-1.5 text-[#f4f7ee]/70 hover:bg-white/10 hover:text-[#f4f7ee]"
            aria-label={hidden ? 'Afficher le solde' : 'Masquer le solde'}>
            {hidden ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
          </button>
        </div>
        <p className="mt-1 text-[11px] text-[#f4f7ee]/55">Données de démonstration · mis à jour à {new Date(wallet.as_of).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>
      </div>
      {movements.length > 0 && (
        <ul className="divide-y divide-white/10 border-t border-white/10 bg-white/[0.03] px-5 sm:px-6">
          {movements.map((m) => {
            const incoming = m.amount > 0
            return (
              <li key={m.id + m.at} className="flex items-center gap-3 py-2.5 text-sm">
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', incoming ? 'bg-[#c2f000] text-[#0a1527]' : 'bg-white/10 text-[#f4f7ee]')}>
                  {incoming ? <ArrowDownLeft className="size-4" aria-hidden /> : <ArrowUpRight className="size-4" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{m.label}</span>
                  <span className="block text-xs text-[#f4f7ee]/55">{when(m.at)}{m.source === 'tamweel' ? ' · Tamweel+' : ''}</span>
                </span>
                <span className={cn('shrink-0 font-bold tabular-nums', incoming ? 'text-[#c2f000]' : 'text-[#f4f7ee]')}>
                  {hidden ? '•••' : `${incoming ? '+' : '−'}${money(Math.abs(m.amount))}`}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <a href="https://kashy.tn" target="_blank" rel="noreferrer"
        className="flex items-center justify-center gap-1.5 border-t border-white/10 py-3 text-xs font-semibold text-[#c2f000] hover:bg-white/5">
        Ouvrir Kashy <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </section>
  )
}
