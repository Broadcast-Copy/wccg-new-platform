/** Invite links carry the code after "#", which browsers never send to a server.
 *  It is kept in localStorage because a new client leaves to confirm their email,
 *  and that link opens in another tab. Used once, then removed. */
export function savedInvite(key: string): string {
  if (typeof window === "undefined") return "";
  const fromLink = new URLSearchParams(window.location.hash.slice(1)).get("invite");
  if (fromLink) localStorage.setItem(key, fromLink);
  return fromLink ?? localStorage.getItem(key) ?? "";
}

export function forgetInvite(key: string): void {
  localStorage.removeItem(key);
  window.history.replaceState(null, "", window.location.pathname);
}
