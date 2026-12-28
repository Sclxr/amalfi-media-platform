/** Exact Better Auth session cookie names used by this app. A substring match is not enough. */
export const SESSION_COOKIE_NAMES = [
  "amalfi.session_token",
  "__Secure-amalfi.session_token",
  "__Host-amalfi.session_token",
  "__Secure-__Host-amalfi.session_token",
] as const;

export function isSessionCookieName(name: string) {
  return (SESSION_COOKIE_NAMES as readonly string[]).includes(name);
}
