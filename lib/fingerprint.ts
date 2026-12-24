/**
 * Fingerprint (FingerprintJS Pro) public configuration.
 *
 * Only the public browser key belongs here. It is the same value the
 * official loader snippet exposes in plain HTML; the secret key must never
 * be shipped to the client.
 *
 * `endpoints` points the JS agent at our custom subdomain. The agent
 * derives the bundle URL from it as
 * `<endpoint>/web/v4/<apiKey>` and sends every identification request to
 * the same origin, which keeps traffic on a domain that matches
 * dermaspaceng.com.
 */
export type FingerprintRegion = 'us' | 'eu' | 'ap'

export type FingerprintConfig = {
  apiKey: string
  region: FingerprintRegion
  endpoints: string[]
}

const DEFAULT_ENDPOINT = 'https://metr.dermaspaceng.com'
const DEFAULT_REGION: FingerprintRegion = 'eu'

function resolveRegion(value: string | undefined): FingerprintRegion {
  const region = value?.trim().toLowerCase()
  return region === 'us' || region === 'eu' || region === 'ap' ? region : DEFAULT_REGION
}

function resolveEndpoint(value: string | undefined): string {
  try {
    return new URL(value?.trim() || DEFAULT_ENDPOINT).origin
  } catch {
    return DEFAULT_ENDPOINT
  }
}

const apiKey = process.env.NEXT_PUBLIC_FINGERPRINT_API_KEY?.trim()

export const FINGERPRINT_ENDPOINT = resolveEndpoint(process.env.NEXT_PUBLIC_FINGERPRINT_ENDPOINT)
export const FINGERPRINT_SCRIPT_URL = apiKey ? `${FINGERPRINT_ENDPOINT}/web/v4/${apiKey}` : null

export const FINGERPRINT_CONFIG: FingerprintConfig | null = apiKey
  ? {
      apiKey,
      region: resolveRegion(process.env.NEXT_PUBLIC_FINGERPRINT_REGION),
      endpoints: [FINGERPRINT_ENDPOINT],
    }
  : null
