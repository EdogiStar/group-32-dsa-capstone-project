const SESSION_KEY = 'ticketly.session'

export function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') } catch { return null }
}
export function saveSession(session) { localStorage.setItem(SESSION_KEY, JSON.stringify({ token: session.token, user: session.user })) }
export function clearSession() { localStorage.removeItem(SESSION_KEY) }
