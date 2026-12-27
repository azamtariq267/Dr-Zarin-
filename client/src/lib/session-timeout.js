export const AUTH_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

export function isSessionExpired(lastActivity, now = Date.now()) {
  const timestamp = Number(lastActivity);
  return Number.isFinite(timestamp) && timestamp > 0 && now - timestamp >= AUTH_IDLE_TIMEOUT_MS;
}

export const isLiveSessionPath = (pathname) => pathname.startsWith("/live-session/");
