import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Compass, Landmark, MessageCircle, ShieldCheck, Wallet } from 'lucide-react'
import { AgentOverlay, AssistantPanel } from '../../components'
import { useAgent } from '../../context/useAgent'
import { useAuth } from '../../context/AuthContext'
import { demoBank, demoCredit, demoGarant, tour } from './agentFlows'
import { useAssistant } from './useAssistant'
import { useVoice } from './useVoice'
import { lang, translate } from '../../lib/i18n'

/**
 * The assistant on every borrower page: the robot docked bottom right, its menu, and the
 * conversation panel. A request prepared in the conversation can be done « with me in the page »:
 * the robot fills the real form and stops on its send button.
 */
export function Assistant() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const { refreshUser } = useAuth()
  const a = useAssistant()
  const agent = useAgent()
  const voice = useVoice({ defaultLang: lang, onHeard: (text, spoken) => a.send(text, spoken) })

  // Read each new reply aloud. In a voice conversation, listen again after it, unless the card now
  // waits for a click (« Confirmer »). The replies already there when the panel opens are not read.
  const messages = a.data?.messages
  const last = messages?.[messages.length - 1]
  const spoken = useRef(undefined)
  const live = useRef({})
  useEffect(() => {
    live.current = { voice, action: a.data?.action, open }
  })
  useEffect(() => {
    if (!last) return
    if (spoken.current === undefined || last.role !== 'assistant' || last.id === spoken.current) {
      if (last.role === 'assistant' || spoken.current === undefined) spoken.current = last.id
      return
    }
    spoken.current = last.id
    const { voice: v, action, open: isOpen } = live.current
    if (!isOpen) return
    v.speak(translate(last.text), () => {
      const now = live.current
      if (now.voice.conversation && now.open && now.action?.status !== 'ready') now.voice.listen()
      else now.voice.endConversation()
    })
    if (action?.status === 'ready') v.endConversation()
  }, [last])

  const openChat = () => {
    a.start()
    setOpen(true)
  }
  const guide = async (steps) => {
    voice.stopAll()
    setOpen(false)
    await agent.runSteps(steps)
    refreshUser?.()
  }

  const items = [
    { label: 'Discuter avec l’assistant', hint: 'Dites ce que vous voulez faire, je m’en occupe.', icon: MessageCircle, onSelect: openChat },
    { label: 'Visite guidée', hint: 'Score, Kashy, profil et documents en 30 secondes.', icon: Compass, onSelect: () => guide(tour(window.innerWidth >= 1024)) },
    { label: 'Demande au fonds solidaire', hint: 'Démo : je remplis, vous envoyez.', icon: Wallet, onSelect: () => guide(demoCredit) },
    { label: 'Demander un garant', hint: 'Démo avec Ahmed (98 765 432).', icon: ShieldCheck, onSelect: () => guide(demoGarant) },
    { label: 'Vérifier ma banque', hint: 'Démo : je choisis la banque, vous autorisez.', icon: Landmark, onSelect: () => guide(demoBank) },
  ]

  return (
    <>
      <AgentOverlay agent={agent} items={items} hidden={open} />
      <AssistantPanel
        open={open}
        onClose={() => {
          voice.stopAll()
          setOpen(false)
        }}
        voice={voice}
        welcome={a.data?.welcome ?? 'Bonjour ! Que voulez-vous faire ?'}
        messages={a.data?.messages}
        suggestions={a.data?.suggestions}
        action={a.data?.action}
        thinking={a.thinking}
        busy={a.busy}
        error={a.error}
        actionError={a.actionError}
        onSend={a.send}
        onAnswer={a.answer}
        onConfirm={async () => {
          if (await a.confirm()) refreshUser?.()
        }}
        onGuide={guide}
        onCancel={a.cancel}
        onReset={a.reset}
        onLink={(to) => {
          if (window.matchMedia('(max-width: 639px)').matches) setOpen(false)
          navigate(to)
        }}
      />
    </>
  )
}
