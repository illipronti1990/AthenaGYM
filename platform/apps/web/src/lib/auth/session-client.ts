/** Client helper — clears HttpOnly session via same-origin route (JS cannot clear HttpOnly). */
export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    /* best-effort */
  }
}
