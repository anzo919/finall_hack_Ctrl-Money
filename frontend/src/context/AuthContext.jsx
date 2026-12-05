import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { SESSION_EXPIRED_EVENT, clearTokens, getAccessToken, getRefreshToken, setTokens } from '../lib/authSession'

const AuthContext = createContext(null)

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)

/** Where each role lands after login. */
// eslint-disable-next-line react-refresh/only-export-components
export const homeFor = (role) => ({ borrower: '/app', garant: '/garant', lender_agent: '/lender', org: '/org' })[role] ?? '/app'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadMe = useCallback(async () => {
    const { data } = await api.get('/me/')
    setUser(data)
    return data
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      if (getAccessToken() || getRefreshToken()) {
        try {
          await loadMe()
        } catch {
          clearTokens()
        }
      }
      if (active) setLoading(false)
    })()
    const onExpired = () => setUser(null)
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => {
      active = false
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
    }
  }, [loadMe])

  const login = useCallback(
    async (phone, password) => {
      const { data } = await api.post('/auth/token/', { username: phone, password })
      setTokens(data)
      return loadMe()
    },
    [loadMe],
  )

  const register = useCallback(async (values) => {
    const { data } = await api.post('/auth/register/', values)
    setTokens(data)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(() => {
    clearTokens()
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, loading, login, register, logout, refreshUser: loadMe }), [user, loading, login, register, logout, loadMe])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
