'use client'

/**
 * Shared logout flow.
 *
 * Why this exists
 * ---------------
 * Before this helper, every "Sign out" button in the product (admin
 * sidebar, staff sidebar, mobile nav, header dropdown, dashboard,
 * Derma AI confirm card, etc.) implemented the same handler:
 *
 *   await fetch('/api/auth/logout', { method: 'POST' })
 *   window.location.href = '/'
 *
 * That looks correct, but it's missing one critical step — clearing
 * the localStorage user cache (`dermaspace.auth.user.v1`) that
 * `useAuth()` seeds SWR with on every render. After the redirect the
 * cookie is gone, but the cached user payload survives, so the FIRST
 * paint of the next page shows the previous user's name and avatar.
 * `useAuth` then revalidates against `/api/auth/me`, gets a 401,
 * clears the cache, and re-renders signed-out — but the user has
 * already seen a brief "still logged in" flash that reads as a bug
 * ("logging out doesn't seem to actually log me out").
 *
 * What this does
 * --------------
 * 1. POSTs `/api/auth/logout` to delete the session row + clear the
 *    `session_id` HTTP cookie server-side.
 * 2. Wipes the localStorage cache via `clearCachedUser()` so the
 *    next page paint has no fallback user to render from.
 * 3. Hard-navigates to the destination (default: `/`). The full
 *    page reload also drops the SWR in-memory cache and any other
 *    component-local state tied to the previous session.
 *
 * Errors are swallowed deliberately — if the network call fails, we
 * still want to clear the local cache and redirect so a stale tab
 * never reads as signed-in indefinitely.
 */

import { clearCachedUser } from '@/lib/auth-cache'

/**
 * Fills the gap between the tap and the /logout page painting: the same plum
 * as that page, so the two read as one screen. A plain DOM node, because this
 * runs outside React and a hard navigation follows.
 */
function showSigningOutOverlay(): void {
  if (typeof document === 'undefined' || document.getElementById('ds-logout-overlay')) return
  try {
    const overlay = document.createElement('div')
    overlay.id = 'ds-logout-overlay'
    overlay.setAttribute('role', 'status')
    overlay.setAttribute('aria-label', 'Signing you out')
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483647;background:#40144D;opacity:0;transition:opacity 200ms ease-out'
    document.body.appendChild(overlay)
    requestAnimationFrame(() => {
      overlay.style.opacity = '1'
    })
  } catch {
    /* DOM unavailable: carry on with the sign-out. */
  }
}

/**
 * Sign the current user out.
 *
 * Rather than doing the network work inline and tearing the tree down
 * under a DOM overlay, every sign-out entry point now hands off to the
 * dedicated `/logout` page. That page is the single, visible "Signing
 * you out…" surface: it performs the same three steps (POST logout →
 * clear local cache → hard navigate) but as a real route, so the user
 * always lands on a proper "we're logging you out" screen instead of a
 * flash of overlay. Keeping this function as the shared entry point
 * means all six call sites (header, mobile nav, admin/staff sidebars,
 * dashboard, Derma AI) keep working unchanged.
 *
 * @param redirectTo  Where to land *after* logout completes. Defaults
 *                    to '/'. Pass `/signin` to drop the user straight
 *                    on the auth page.
 */
export async function logoutAndRedirect(redirectTo: string = '/'): Promise<void> {
  // Clear every client-side representation of the signed-in user before
  // navigating. This makes headers, bottom navigation, and other mounted
  // auth consumers switch to their signed-out state immediately instead of
  // waiting for the logout route's network request to finish.
  clearCachedUser()
  window.dispatchEvent(new Event('auth-logout'))

  // Immediate feedback for the gap between tap and the /logout page
  // painting, then hand off. The overlay is torn down by the full
  // navigation that follows.
  showSigningOutOverlay()
  window.location.replace(`/logout?redirect=${encodeURIComponent(redirectTo)}`)
}

/**
 * The actual teardown, called from the `/logout` page once it has
 * painted its "Signing you out…" screen.
 *
 * 1. POST `/api/auth/logout` to delete the session row + clear the
 *    `session_id` cookie server-side.
 * 2. Wipe the localStorage user cache so the next page's first paint
 *    has no stale "logged-in" fallback to render from.
 *
 * The page then says goodbye, or offers another try. Its links are plain
 * anchors: a full reload is the only reliable way to drop the SWR cache.
 */
async function cleanupPushSubscriptionOnLogout(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager?.getSubscription().catch(() => null)
    if (!sub) return
    await Promise.race([
      Promise.allSettled([
        fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          keepalive: true,
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }),
        sub.unsubscribe(),
      ]),
      new Promise((resolve) => setTimeout(resolve, 400)),
    ])
  } catch {
    /* best-effort cleanup */
  }
}

async function clearOfflineCachesOnLogout(): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    const tasks: Promise<unknown>[] = []
    if ('serviceWorker' in navigator) {
      tasks.push(
        navigator.serviceWorker
          .getRegistration()
          .then((reg) => {
            reg?.active?.postMessage({ type: 'ds.clearCache' })
            navigator.serviceWorker.controller?.postMessage({ type: 'ds.clearCache' })
          })
          .catch(() => {}),
      )
    }
    if ('caches' in window) {
      tasks.push(
        caches
          .keys()
          .then((names) =>
            Promise.all(
              names
                .filter((name) => name.startsWith('dermaspace-'))
                .map((name) => caches.delete(name).catch(() => {})),
            ),
          )
          .catch(() => {}),
      )
    }
    if (tasks.length > 0) {
      await Promise.race([
        Promise.allSettled(tasks),
        new Promise((resolve) => setTimeout(resolve, 250)),
      ])
    }
  } catch {
    /* best-effort cache cleanup */
  }
}

/** Ends the session. False when the server could not be reached, so the page never claims a sign-out that did not happen. */
export async function performLogout(): Promise<boolean> {
  // Clear local auth state first so a slow network request cannot preserve a
  // stale user in another mounted surface.
  try {
    clearCachedUser()
    window.dispatchEvent(new Event('auth-logout'))
  } catch {
    /* browser globals unavailable: continue with the server sign-out */
  }

  await Promise.all([
    cleanupPushSubscriptionOnLogout(),
    clearOfflineCachesOnLogout(),
  ])

  let ended = false
  try {
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      keepalive: true,
      signal: AbortSignal.timeout(12_000),
    })
    ended = res.ok
  } catch {
    /* offline or timed out */
  }

  // Again, in case another tab re-wrote the cache mid-request.
  clearCachedUser()
  return ended
}
