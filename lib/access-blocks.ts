/**
 * Pure rules for the admin "Blocked visitors" page. Edge-safe: no I/O.
 *
 * The database table `access_blocks` is the source of truth. The same list is
 * enforced in two places: this site's middleware, and one Cloudflare rule.
 */
import {
  extractPublicClientIp,
  isPublicClientIp,
  normalizeCountryCode,
  resolveRequestCountry,
} from './geo-blocking'

export const HOME_COUNTRY = 'NG'

/** Sent by payment, mail and scheduling services, which sign their own requests. */
export const ALWAYS_OPEN_PATHS = [
  '/api/webhooks/',
  '/api/cron/',
  '/api/internal/',
  '/api/inbound/',
] as const

export function isAlwaysOpenPath(pathname: string): boolean {
  return ALWAYS_OPEN_PATHS.some((prefix) => pathname.startsWith(prefix))
}

/** https://www.cloudflare.com/ips/ (read 2027-01-02). */
export const CLOUDFLARE_RANGES = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
] as const

const COUNTRY_CODES =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ')

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

export function countryOptions(): { code: string; name: string }[] {
  return COUNTRY_CODES.filter((code) => code !== HOME_COUNTRY)
    .map((code) => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

export function parseCountry(input: unknown): string | null {
  const code = normalizeCountryCode(typeof input === 'string' ? input : null)
  return code && COUNTRY_CODES.includes(code) ? code : null
}

// --- IP addresses ----------------------------------------------------------
// An address is held as 16-bit groups: 2 for IPv4, 8 for IPv6.

function parseAddress(raw: string): number[] | null {
  const text = raw.trim().toLowerCase()
  const v4 = (value: string): number[] | null => {
    if (!/^(0|[1-9]\d{0,2})(\.(0|[1-9]\d{0,2})){3}$/.test(value)) return null
    const [a, b, c, d] = value.split('.').map(Number)
    return [a, b, c, d].some((n) => n > 255) ? null : [a * 256 + b, c * 256 + d]
  }
  if (!text.includes(':')) return v4(text)

  let body = text
  const tail = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(text)
  if (tail) {
    const groups = v4(tail[2])
    if (!groups) return null
    body = tail[1] + groups.map((g) => g.toString(16)).join(':')
  }
  const halves = body.split('::')
  if (halves.length > 2) return null
  const read = (part: string) => (part === '' ? [] : part.split(':'))
  const head = read(halves[0])
  const end = halves.length === 2 ? read(halves[1]) : []
  const gap = 8 - head.length - end.length
  if (halves.length === 2 ? gap < 1 : gap !== 0) return null
  const words = [...head, ...(Array(gap).fill('0') as string[]), ...end]
  if (!words.every((word) => /^[0-9a-f]{1,4}$/.test(word))) return null
  const groups = words.map((word) => parseInt(word, 16))
  // ::ffff:1.2.3.4 is the IPv4 address 1.2.3.4.
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) return groups.slice(6)
  return groups
}

function formatAddress(groups: number[]): string {
  if (groups.length === 2) {
    return groups.flatMap((g) => [g >> 8, g & 255]).join('.')
  }
  let best = { start: -1, length: 1 }
  for (let i = 0; i < 8; i++) {
    let length = 0
    while (i + length < 8 && groups[i + length] === 0) length++
    if (length > best.length) best = { start: i, length }
  }
  const hex = groups.map((g) => g.toString(16))
  if (best.start < 0) return hex.join(':')
  return `${hex.slice(0, best.start).join(':')}::${hex.slice(best.start + best.length).join(':')}`
}

function maskGroups(groups: number[], prefix: number): number[] {
  return groups.map((group, index) => {
    const bits = Math.min(16, Math.max(0, prefix - index * 16))
    return group & ((0xffff << (16 - bits)) & 0xffff)
  })
}

interface IpRange {
  groups: number[]
  prefix: number
}

function parseRange(raw: string): IpRange | null {
  const parts = raw.trim().split('/')
  if (parts.length > 2) return null
  const groups = parseAddress(parts[0])
  if (!groups) return null
  const size = groups.length * 16
  if (parts.length === 2 && !/^\d{1,3}$/.test(parts[1])) return null
  const prefix = parts.length === 2 ? Number(parts[1]) : size
  if (prefix > size) return null
  return { groups: maskGroups(groups, prefix), prefix }
}

function rangeContains(range: IpRange, groups: number[]): boolean {
  if (range.groups.length !== groups.length) return false
  return maskGroups(groups, range.prefix).every((g, i) => g === range.groups[i])
}

export function ipInRanges(ip: string | null | undefined, ranges: readonly string[]): boolean {
  const groups = ip ? parseAddress(ip) : null
  if (!groups) return false
  return ranges.some((raw) => {
    const range = parseRange(raw)
    return range ? rangeContains(range, groups) : false
  })
}

function rangesOverlap(a: IpRange, b: IpRange): boolean {
  return a.prefix <= b.prefix ? rangeContains(a, b.groups) : rangeContains(b, a.groups)
}

const PRIVATE_RANGES = [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
  '172.16.0.0/12', '192.168.0.0/16', '224.0.0.0/3', '::/128', '::1/128',
  'fc00::/7', 'fe80::/10', 'ff00::/8',
]

export type ParsedIp = { ok: true; value: string } | { ok: false; error: string }

/** Validates what an admin typed and returns one canonical form of it. */
export function parseIpBlock(input: unknown): ParsedIp {
  const range = typeof input === 'string' ? parseRange(input) : null
  if (!range) {
    return { ok: false, error: 'Enter a valid IP address, for example 203.0.113.7.' }
  }
  const isV4 = range.groups.length === 2
  if (range.prefix < (isV4 ? 16 : 32)) {
    return {
      ok: false,
      error: `That range is too wide. Use /${isV4 ? 16 : 32} or a higher number.`,
    }
  }
  const overlaps = (list: readonly string[]) =>
    list.some((raw) => rangesOverlap(parseRange(raw)!, range))
  if (overlaps(PRIVATE_RANGES)) {
    return { ok: false, error: 'That is a private address. Visitors never arrive from it.' }
  }
  if (overlaps(CLOUDFLARE_RANGES)) {
    return { ok: false, error: 'That address belongs to Cloudflare. Blocking it could block everyone.' }
  }
  const address = formatAddress(range.groups)
  return {
    ok: true,
    value: range.prefix === (isV4 ? 32 : 128) ? address : `${address}/${range.prefix}`,
  }
}

// --- Who is visiting -------------------------------------------------------

export interface Visitor {
  ip: string | null
  country: string | null
  /** The request reached Vercel from a Cloudflare server. */
  viaCloudflare: boolean
}

/**
 * Vercel overwrites `x-real-ip` with the address that connected to it, so it is
 * the only address a visitor cannot forge. Cloudflare's own headers are believed
 * only when that address is a Cloudflare server. Otherwise anyone could send
 * `cf-connecting-ip` and walk round a block.
 */
export function resolveVisitor(
  headers: Pick<Headers, 'get'>,
  geoCountry?: string | null,
): Visitor {
  const peer = headers.get('x-vercel-id')
    ? headers.get('x-real-ip') || headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
    : null

  if (!peer) {
    return {
      ip: extractPublicClientIp(headers),
      country: resolveRequestCountry(headers, geoCountry),
      viaCloudflare: false,
    }
  }
  if (ipInRanges(peer, CLOUDFLARE_RANGES)) {
    const ip = headers.get('cf-connecting-ip')?.trim() || null
    return {
      ip: isPublicClientIp(ip) ? ip : null,
      // Vercel's own country is the Cloudflare server's here, so never use it.
      country: normalizeCountryCode(headers.get('cf-ipcountry')),
      viaCloudflare: true,
    }
  }
  return {
    ip: isPublicClientIp(peer) ? peer : null,
    country:
      normalizeCountryCode(geoCountry) ?? normalizeCountryCode(headers.get('x-vercel-ip-country')),
    viaCloudflare: false,
  }
}

/**
 * Headers for the route behind the middleware. Sign-in limits and location
 * lookups read these, so behind Cloudflare they must carry the visitor's
 * details, not those of a Cloudflare server shared by many customers.
 * Returns null when nothing needs to change.
 */
export function visitorHeaders(headers: Headers, visitor: Visitor): Headers | null {
  if (!headers.get('x-vercel-id')) return null
  const next = new Headers(headers)
  if (!visitor.viaCloudflare) {
    const forged = ['cf-connecting-ip', 'cf-ipcountry', 'true-client-ip', 'cf-ipcity', 'cf-region']
      .filter((name) => next.has(name))
    forged.forEach((name) => next.delete(name))
    return forged.length > 0 ? next : null
  }
  if (visitor.ip) {
    next.set('x-forwarded-for', visitor.ip)
    next.set('x-real-ip', visitor.ip)
  }
  for (const name of ['x-vercel-ip-country', 'x-vercel-ip-country-region', 'x-vercel-ip-city',
    'x-vercel-ip-latitude', 'x-vercel-ip-longitude', 'x-vercel-ip-timezone', 'x-vercel-ip-postal-code']) {
    next.delete(name)
  }
  if (visitor.country) next.set('x-vercel-ip-country', visitor.country)
  return next
}

// --- Cloudflare rule -------------------------------------------------------

/** https://developers.cloudflare.com/ruleset-engine/rules-language/expressions/ */
export const CLOUDFLARE_EXPRESSION_LIMIT = 4096

export interface ActiveBlocks {
  countries: string[]
  ips: string[]
}

/**
 * One rule for the whole list, so it uses one of the five a free plan allows.
 * Addresses that do not fit are left out, oldest first, and stay blocked by the
 * site itself.
 */
export function buildCloudflareExpression(blocks: ActiveBlocks): {
  expression: string | null
  omittedIps: number
} {
  if (blocks.countries.length === 0 && blocks.ips.length === 0) {
    return { expression: null, omittedIps: 0 }
  }
  const open = ALWAYS_OPEN_PATHS.map((path) => `starts_with(http.request.uri.path, "${path}")`)
  const countries =
    blocks.countries.length > 0
      ? `ip.src.country in {${[...blocks.countries].sort().map((c) => `"${c}"`).join(' ')}}`
      : null
  const build = (ips: string[]) => {
    const parts = [countries, ips.length > 0 ? `ip.src in {${ips.join(' ')}}` : null].filter(Boolean)
    return parts.length === 0
      ? null
      : `(${parts.join(' or ')}) and not (${open.join(' or ')})`
  }
  const ips = [...blocks.ips]
  let expression = build(ips)
  while (expression && expression.length > CLOUDFLARE_EXPRESSION_LIMIT) {
    ips.pop()
    expression = build(ips)
  }
  return { expression, omittedIps: blocks.ips.length - ips.length }
}
