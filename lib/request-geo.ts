/** Native Workers requests have `cf`; Node/Vercel requests may not. */
export interface CloudflareGeo {
  country?: string
  city?: string
  region?: string
}

export function getCloudflareGeo(request: Request): CloudflareGeo | undefined {
  return (request as Request & { cf?: CloudflareGeo }).cf
}
