export interface PageVisit {
  id: string | number
  path: string
  title: string | null
  referrer: string | null
  created_at: string
}

export interface PageVisitHistory {
  user: { id: string; first_name: string; last_name: string }
  visits: PageVisit[]
  total: number
  nextCursor: string | null
}

const privateKey = /token|code|secret|password|passwd|pwd|authorization|credential|signature|session|api.?key|jwt|^key$|^auth$/i

/** Display only: never send stored credentials back to the browser in history. */
export function maskVisitedUrl(value: string, depth = 0): string {
  if (!value) return value
  const clean = value.replace(/(https?:\/\/)[^/@\s]+:[^/@\s]+@/gi, '$1[redacted]@')
  const hashAt = clean.indexOf('#')
  const beforeHash = hashAt < 0 ? clean : clean.slice(0, hashAt)
  const hash = hashAt < 0 ? '' : clean.slice(hashAt + 1)
  const queryAt = beforeHash.indexOf('?')
  const maskParams = (text: string) => {
    const params = new URLSearchParams(text)
    const result = new URLSearchParams()
    for (const [key, val] of params) {
      const normalKey = key.replace(/[^a-z0-9]/gi, '')
      result.append(key, privateKey.test(normalKey)
        ? '[redacted]'
        : /[?#]/.test(val)
          ? depth < 3 ? maskVisitedUrl(val, depth + 1) : '[redacted]'
          : val)
    }
    return result.toString().replace(/%5Bredacted%5D/g, '[redacted]')
  }
  const main = queryAt < 0
    ? beforeHash
    : `${beforeHash.slice(0, queryAt)}?${maskParams(beforeHash.slice(queryAt + 1))}`
  return main + (hashAt < 0 ? '' : `#${hash.includes('=') ? maskParams(hash) : hash}`)
}

export function sanitizePageVisit<T extends PageVisit>(visit: T): T {
  return {
    ...visit,
    path: maskVisitedUrl(visit.path),
    title: visit.title ? maskVisitedUrl(visit.title) : null,
    referrer: visit.referrer ? maskVisitedUrl(visit.referrer) : null,
  }
}

export interface PageVisitCursor { at: string; id: string }

export function encodePageVisitCursor(visit: PageVisit): string {
  return Buffer.from(JSON.stringify({ at: visit.created_at, id: String(visit.id) })).toString('base64url')
}

export function decodePageVisitCursor(raw: string | null): PageVisitCursor | null {
  if (!raw) return null
  if (raw.length > 512 || !/^[a-zA-Z0-9_-]+$/.test(raw)) throw new Error('Invalid history cursor')
  let value: unknown
  try {
    value = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))
  } catch {
    throw new Error('Invalid history cursor')
  }
  const cursor = value as PageVisitCursor
  if (!cursor || typeof cursor.at !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(cursor.at) ||
      !Number.isFinite(Date.parse(cursor.at)) ||
      new Date(cursor.at).toISOString().slice(0, 19) !== cursor.at.slice(0, 19) ||
      typeof cursor.id !== 'string' || !/^[1-9]\d{0,18}$/.test(cursor.id) ||
      BigInt(cursor.id) > BigInt('9223372036854775807')) {
    throw new Error('Invalid history cursor')
  }
  return { at: cursor.at, id: cursor.id }
}
