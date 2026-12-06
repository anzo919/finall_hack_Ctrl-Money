import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../lib/api'

const POLL_MS = 15000

/** The bell: polls /notifications/ while signed in, and again when the tab gets focus. */
export function useNotifications(enabled = true) {
  const [state, setState] = useState({ unread: 0, items: [] })
  const timer = useRef(null)

  const reload = useCallback(async () => {
    if (!enabled || document.hidden) return
    try {
      const { data } = await api.get('/notifications/')
      setState(data)
    } catch {
      // The bell is not worth an error message: the next poll retries.
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return undefined
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload()
    timer.current = setInterval(reload, POLL_MS)
    const onFocus = () => reload()
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearInterval(timer.current)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [enabled, reload])

  const markRead = useCallback(async (id) => {
    setState((s) => ({
      unread: id ? Math.max(0, s.unread - (s.items.some((n) => n.id === id && !n.read) ? 1 : 0)) : 0,
      items: s.items.map((n) => (!id || n.id === id ? { ...n, read: true } : n)),
    }))
    try {
      await api.post('/notifications/read/', id ? { id } : {})
    } catch {
      reload()
    }
  }, [reload])

  return { ...state, reload, markRead }
}
