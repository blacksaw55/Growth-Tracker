/** Where a signed-out visitor goes instead of `to`, or null to open the page they asked for. */
export function signedOutRedirect(
  to: { name?: unknown; meta: { bare?: boolean } },
  auth: { configured: boolean; mode: 'preview' | 'account'; previewChosen: boolean },
): { name: 'login' } | null {
  if (auth.mode === 'account') return null
  if (to.name === 'welcome') return { name: 'login' }
  // Without accounts set up there is nothing to sign in to: Preview is the whole app.
  if (to.meta.bare || !auth.configured || auth.previewChosen) return null
  return { name: 'login' }
}
