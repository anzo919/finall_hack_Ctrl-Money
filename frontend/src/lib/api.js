/**
 * Axios instance with JWT and a single shared refresh — adapted from Optiflows frontend/src/lib/axios.js.
 */
import axios from 'axios'
import { forceLogout, getAccessToken, getRefreshToken, isTokenExpired, setTokens } from './authSession'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'

const api = axios.create({ baseURL: `${API_BASE_URL}/api` })

const isAuthCall = (url = '') => url.includes('/auth/token') || url.includes('/auth/register')

let refreshPromise = null

async function refreshAccess() {
  const refresh = getRefreshToken()
  if (!refresh || isTokenExpired(refresh, 0)) throw new Error('refresh_expired')
  const { data } = await axios.post(`${API_BASE_URL}/api/auth/token/refresh/`, { refresh })
  setTokens(data)
  return data.access
}

function sharedRefresh() {
  refreshPromise ??= refreshAccess().finally(() => {
    refreshPromise = null
  })
  return refreshPromise
}

api.interceptors.request.use(async (config) => {
  if (isAuthCall(config.url)) return config
  let token = getAccessToken()
  if (token && isTokenExpired(token)) {
    try {
      token = await sharedRefresh()
    } catch {
      forceLogout()
      throw new axios.Cancel('session_expired')
    }
  }
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config
    if (error.response?.status === 401 && original && !original._retried && !isAuthCall(original.url)) {
      original._retried = true
      try {
        const token = await sharedRefresh()
        original.headers.Authorization = `Bearer ${token}`
        return api(original)
      } catch {
        forceLogout()
      }
    }
    return Promise.reject(error)
  },
)

/** Human message from a DRF error: `detail`, else the first field error. */
export function apiError(error, fallback = 'Une erreur est survenue. Réessayez.') {
  if (axios.isCancel(error)) return 'Session expirée. Reconnectez-vous.'
  const data = error?.response?.data
  if (!error?.response) return 'Serveur injoignable. Vérifiez que le backend tourne.'
  if (typeof data === 'string') return fallback
  if (data?.detail) return Array.isArray(data.detail) ? data.detail[0] : data.detail
  const first = data && Object.values(data)[0]
  return (Array.isArray(first) ? first[0] : first) || fallback
}

/** Field errors keyed by field name, for forms. */
export function fieldErrors(error) {
  const data = error?.response?.data
  if (!data || typeof data !== 'object') return {}
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)]))
}

export default api
