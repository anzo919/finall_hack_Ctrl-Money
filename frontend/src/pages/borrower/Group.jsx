import { useState } from 'react'
import { Users } from 'lucide-react'
import { Alert, Button, Card, CardHeader, EmptyState, GuaranteeGroupCard, Input, Loading, Modal, useToast } from '../../components'
import api, { apiError } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { BackToProfile } from './BackToProfile'

export function Group() {
  const toast = useToast()
  const mine = useApi('/groups/mine/')
  const [name, setName] = useState('')
  const [invite, setInvite] = useState({ open: false, phone: '', error: '' })
  const [error, setError] = useState('')

  if (mine.loading && !mine.data) return <Loading />
  const { group, invitations } = mine.data ?? {}

  const act = async (fn, ok) => {
    setError('')
    try {
      await fn()
      toast(ok)
      mine.reload()
      return true
    } catch (e) {
      setError(apiError(e))
      return false
    }
  }

  const sendInvite = async () => {
    try {
      await api.post(`/groups/${group.id}/invite/`, { phone: invite.phone })
      setInvite({ open: false, phone: '', error: '' })
      toast('Invitation envoyée.')
      mine.reload()
    } catch (e) {
      setInvite((s) => ({ ...s, error: apiError(e) }))
    }
  }

  return (
    <>
      <BackToProfile section="social" />
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-forest-900 sm:text-3xl">Groupe de Garantie</h1>
        <p className="mt-1 text-sm text-ink-700">Un cercle de personnes qui se font confiance et se portent garantes les unes des autres. Les institutions voient le groupe comme une seule responsabilité partagée.</p>
      </div>
      {error && <Alert tone="error">{error}</Alert>}

      {invitations?.length > 0 && !group && (
        <Card tone="sun">
          <CardHeader title="Invitations reçues" />
          <ul className="space-y-2">
            {invitations.map((i) => (
              <li key={i.group_id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/80 p-3">
                <div>
                  <p className="font-bold text-ink-900">{i.name}</p>
                  <p className="text-xs text-ink-500">Invitée par {i.invited_by}</p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => act(() => api.post(`/groups/${i.group_id}/join/`), 'Bienvenue dans le groupe !')}>Rejoindre</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {group ? (
        <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
          <GuaranteeGroupCard group={group} onInvite={() => setInvite({ open: true, phone: '', error: '' })} />
          <Card tone="leaf">
            <p className="font-bold text-ink-900">Comment ça marche</p>
            <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm text-ink-700">
              <li>Le score commun est la moyenne des scores des membres.</li>
              <li>À partir de 3 membres, chacun gagne des points de confiance sociale.</li>
              <li>Chaque membre accède à des procédures plus simples auprès des institutions.</li>
            </ul>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader icon={Users} title="Créer un groupe" subtitle="Famille, voisins, coopérative : invitez ensuite les membres par leur numéro." />
          <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); act(() => api.post('/groups/mine/', { name }), 'Groupe créé.') }}>
            <Input label="Nom du groupe" showLabel value={name} onChange={(e) => setName(e.target.value)} required minLength={3} />
            <Button type="submit" variant="secondary">Créer</Button>
          </form>
          {!invitations?.length && <div className="mt-5"><EmptyState icon={Users} title="Pas encore de groupe">Créez-en un ou attendez l’invitation d’un proche.</EmptyState></div>}
        </Card>
      )}

      <Modal
        open={invite.open}
        onClose={() => setInvite({ open: false, phone: '', error: '' })}
        title="Inviter un membre"
        footer={<><Button variant="ghost" onClick={() => setInvite({ open: false, phone: '', error: '' })}>Annuler</Button><Button variant="secondary" onClick={sendInvite}>Inviter</Button></>}
      >
        <Input label="Numéro de téléphone" showLabel type="tel" value={invite.phone} onChange={(e) => setInvite((s) => ({ ...s, phone: e.target.value }))} error={invite.error} />
      </Modal>
    </>
  )
}
