const SESSION_KEY = 'ticketly.session';

export function getSession() {
  const value = localStorage.getItem(SESSION_KEY);
  return value ? JSON.parse(value) : null;
}

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function requireSession(role) {
  const session = getSession();
  if (!session?.token) {
    location.href = '/login.html';
    return null;
  }
  if (role && session.user?.role !== role) {
    location.href = '/';
    return null;
  }
  return session;
}
