/**
 * Fingerprint (FingerprintJS Pro) public configuration.
 *
 * Every deployment-specific value comes from NEXT_PUBLIC_* environment
 * variables, so no key, region, or endpoint is committed to the
 * repository. Only the public browser key belongs here; the secret key
 * must never reach the client.
 */
export type FingerprintConfig = {
  apiKey: string
  region: string
  endpoints: string[]
}

function resolveEndpoint(value: string | undefined): string | null {
  const raw = value?.trim()
  if (!raw) return null

  try {
    return new URL(raw).origin
  } catch {
    return null
  }
}

const apiKey = process.env.NEXT_PUBLIC_FINGERPRINT_API_KEY?.trim()
const region = process.env.NEXT_PUBLIC_FINGERPRINT_REGION?.trim().toLowerCase()
const endpoint = resolveEndpoint(process.env.NEXT_PUBLIC_FINGERPRINT_ENDPOINT)

export const FINGERPRINT_CONFIG: FingerprintConfig | null =
  apiKey && region && endpoint
    ? { apiKey, region, endpoints: [endpoint] }
    : null
