import { useCallback, useState } from 'react'
import api from '../../lib/api'
import { useJobPoll } from '../../hooks/useJobPoll'
import { lang as uiLang } from '../../lib/i18n'

const detail = (e) => e?.response?.data?.detail || 'Une erreur est survenue. Réessayez.'

/**
 * The assistant's conversation: the server owns it (thread, action, suggestions).
 * A message starts a job; we poll its light status, then reload the thread once.
 */
export function useAssistant() {
  const [data, setData] = useState(null)
  const [pendingId, setPendingId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  const load = useCallback(async () => {
    const { data: d } = await api.get('/assistant/thread/')
    setData(d)
    const waiting = d.pending && d.messages.findLast((m) => m.role === 'user' && m.status === 'pending')
    setPendingId(waiting ? waiting.id : null)
    return d
  }, [])

  /** Loads the conversation the first time the panel opens. */
  const start = () => {
    if (!data) load().catch((e) => setError(detail(e)))
  }

  const job = useJobPoll(pendingId ? `/assistant/messages/${pendingId}/status/` : null, {
    interval: 900,
    onDone: (j) => {
      if (j.state === 'FAILED') setError('Je n’ai pas pu traiter ce message. Réessayez dans un instant.')
      load().catch((e) => setError(detail(e)))
    },
  })

  /** `lang` is the language the person spoke in (fr, en, tn); typed messages use the interface language. */
  const send = async (text, lang = uiLang) => {
    setError('')
    setActionError('')
    const temp = { id: `local-${Date.now()}`, role: 'user', text, status: 'pending' }
    setData((d) => ({ ...d, messages: [...(d?.messages ?? []), temp], action: d?.action }))
    try {
      const { data: res } = await api.post('/assistant/messages/', { text, client_msg_id: crypto.randomUUID(), lang })
      setPendingId(res.message.id)
    } catch (e) {
      setError(detail(e))
      setData((d) => ({ ...d, messages: d.messages.filter((m) => m.id !== temp.id) }))
    }
  }

  const act = async (path, body) => {
    setBusy(true)
    setActionError('')
    try {
      const { data: d } = await api.post(path, body)
      setData(d)
      return true
    } catch (e) {
      setActionError(detail(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  const id = data?.action?.id
  return {
    data,
    start,
    thinking: Boolean(pendingId) && job?.state !== 'SUCCEEDED' && job?.state !== 'FAILED',
    busy,
    error,
    actionError,
    send,
    answer: (values) => act(`/assistant/actions/${id}/answer/`, { values }),
    confirm: () => act(`/assistant/actions/${id}/confirm/`),
    cancel: () => act(`/assistant/actions/${id}/cancel/`),
    reset: () => act('/assistant/reset/'),
  }
}
