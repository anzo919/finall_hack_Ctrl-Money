import { UserPlus, Users } from 'lucide-react'
import { Avatar, Badge, Button, Card, CardHeader, ScoreRing } from '../ui'
import { formatTND } from '../../lib/format'

/** A Guarantee Group: members pool their scores and vouch for each other. */
export function GuaranteeGroupCard({ group, onInvite }) {
  return (
    <Card>
      <CardHeader icon={Users} title="Groupe de Garantie" subtitle={group.name} />
      <div className="flex items-center gap-4 rounded-2xl bg-leaf-50 p-4">
        <ScoreRing value={group.combinedScore} size={84} stroke={8} label={`Score commun ${group.combinedScore} sur 100`} />
        <div>
          <p className="text-sm text-ink-700">Score commun</p>
          <p className="text-sm text-ink-700">
            Crédit accessible : <strong className="text-forest-800">{formatTND(group.maxCredit)}</strong> / membre
          </p>
          <Badge className="mt-1.5">Responsabilité partagée</Badge>
        </div>
      </div>
      <ul className="mt-4 space-y-2.5">
        {group.members.map((m) => (
          <li key={m.name} className="flex items-center gap-3 text-sm">
            <Avatar name={m.name} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-ink-900">{m.name}</span>
              <span className="block text-xs text-ink-500">{m.role}</span>
            </span>
            {m.status === 'invited' ? (
              <Badge variant="neutral">Invité(e)</Badge>
            ) : (
              <span className="font-bold text-forest-700 tabular-nums">{m.score}</span>
            )}
          </li>
        ))}
      </ul>
      {onInvite && (
      <Button variant="soft" fullWidth leftIcon={UserPlus} className="mt-5" onClick={onInvite}>
        Inviter un membre
      </Button>
      )}
    </Card>
  )
}
