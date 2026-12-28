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
  const voice = useVoice({
    defaultLang: lang,
    onHeard: (text, spoken) => a.send(text, spoken),
    onAudio: (blob, spoken) => a.sendAudio(blob, spoken),
  })

  // Each reply is shown and read in the language the person wrote in (the server tells it, `m.lang`):
  // French, English or Tunisian. The welcome follows the language chosen in the panel. Tunisian is
  // read by Gemini's voice (the French text is the fallback when it can't be had).
  const replyText = (t, l) => translate(t, l ?? voice.lang)
  const spoken = (t, l) => {
    const to = l ?? voice.lang
    return [translate(t, to), to, t]
  }

  // Read each new reply aloud. The microphone does not reopen by itself: the person presses it to
  // answer. The replies already there when the panel opens are not read.
  const messages = a.data?.messages
  const last = messages?.[messages.length - 1]
  const spokenId = useRef(undefined)
  const live = useRef({})
  useEffect(() => {
    live.current = { voice, open, spoken }
  })
  useEffect(() => {
    if (!last) return
    if (spokenId.current === undefined || last.role !== 'assistant' || last.id === spokenId.current) {
      if (last.role === 'assistant' || spokenId.current === undefined) spokenId.current = last.id
      return
    }
    spokenId.current = last.id
    const { voice: v, open: isOpen, spoken: toSay } = live.current
    if (!isOpen) return
    const [words, wordsLang, fallback] = toSay(last.text, last.lang)
    v.speak(words, () => v.endConversation(), wordsLang, fallback) // the person presses the mic again to answer
  }, [last])

  // When the robot stops (done, « Arrêter », Escape), its voice stops too.
  const wasRunning = useRef(false)
  useEffect(() => {
    if (wasRunning.current && !agent.isRunning) live.current.voice?.stopAll()
    wasRunning.current = agent.isRunning
  }, [agent.isRunning])

  const openChat = () => {
    a.start()
    setOpen(true)
  }
  const guide = async (steps) => {
    voice.stopAll()
    setOpen(false)
    // The robot speaks the conversation's language: the last reply's, else the panel's
    const convLang = a.data?.messages?.findLast((m) => m.role === 'assistant')?.lang
    voice.prefetch([...steps.map((s) => s.label), 'Tout est prêt !', 'Merci, c’est envoyé !'].map((l) => spoken(l, convLang)[0]))
    await agent.runSteps(steps, { narrate: (label) => voice.say(...spoken(label, convLang)) })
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
        replyText={replyText}
        welcome={a.data?.welcome ?? 'Bonjour ! Que voulez-vous faire ?'}
        messages={a.data?.messages}
        suggestions={a.data?.suggestions}
        action={a.data?.action}
        thinking={a.thinking}
        busy={a.busy}
        error={a.error}
        actionError={a.actionError}
        onSend={(t) => a.send(t, voice.lang)}
        onAnswer={(values) => a.answer(values, voice.lang)}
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
