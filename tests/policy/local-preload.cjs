/* Only the fake .test DB and Resend requests are redirected. Load ONLY in the
 * throwaway test app: NODE_OPTIONS="--require ./tests/policy/local-preload.cjs".
 * No production credentials belong in this process. */
if (process.env.POLICY_LOCAL_HARNESS !== 'throwaway') throw Error('Local harness must be explicitly enabled.')
if (!process.env.DATABASE_URL?.includes('@ep-policy-db.test/')) throw Error('Local harness requires the fake policy database URL.')
const originalFetch = globalThis.fetch
globalThis.fetch = (input, options) => {
  const url = new URL(typeof input === 'string' ? input : input.url || String(input))
  if (url.hostname.endsWith('.test') && url.pathname === '/sql') return originalFetch('http://127.0.0.1:5434/sql', options)
  if (url.hostname === 'api.resend.com' && url.pathname === '/emails') return originalFetch('http://127.0.0.1:5434/mail', options)
  return originalFetch(input, options)
}
