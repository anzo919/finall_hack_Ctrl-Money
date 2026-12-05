/** Shared JWT session helpers — adapted from Optiflows frontend/src/lib/authSession.js. */

const ACCESS_KEY = 'tamweel_access'
const REFRESH_KEY = 'tamweel_refresh'
export const SESSION_EXPIRED_EVENT = 'tamweel:session-expired'

export const getAccessToken = () => localStorage.getItem(ACCESS_KEY)
export const getRefreshToken = () => localStorage.getItem(REFRESH_KEY)

export function setTokens({ access, refresh }) {
  if (access) localStorage.setItem(ACCESS_KEY, access)
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh)
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

/** Decode the JWT payload without verifying it (expiry and routing hints only). */
export function readJwtPayload(token) {
  try {
    const part = token?.split('.')[1]
    return part ? JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) : null
  } catch {
    return null
  }
}

export function isTokenExpired(token, skewSeconds = 30) {
  const payload = readJwtPayload(token)
  return !payload?.exp || payload.exp * 1000 <= Date.now() + skewSeconds * 1000
}

/** Clear tokens and tell AuthContext; the router then sends the user to /login. */
export function forceLogout(reason = 'expired') {
  clearTokens()
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { reason } }))
}
