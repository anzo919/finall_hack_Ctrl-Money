import { useCallback, useEffect, useState } from 'react'
import api, { apiError } from '../lib/api'

/** GET a resource. Returns { data, error, loading, reload, setData }. Pass url=null to skip. */
export function useApi(url) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(url) })

  const reload = useCallback(async () => {
    if (!url) return null
    setState((s) => ({ ...s, loading: true }))
    try {
      const { data } = await api.get(url)
      setState({ data, error: null, loading: false })
      return data
    } catch (e) {
      setState((s) => ({ ...s, error: apiError(e), loading: false }))
      return null
    }
  }, [url])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload()
  }, [reload])

  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), [])
  return { ...state, reload, setData }
}
