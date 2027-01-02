import { NextRequest, NextResponse } from 'next/server'
import { lookupCountryByIp, normalizeCountryCode } from '@/lib/geo-blocking'
import { resolveVisitor } from '@/lib/access-blocks'
import { getActiveBlocks } from '@/lib/access-gate'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const requestGeoCountry = (request as NextRequest & { geo?: { country?: string } }).geo?.country
  const visitor = resolveVisitor(request.headers, requestGeoCountry)
  let country = visitor.country
  let source: 'header' | 'ip' | 'none' = country ? 'header' : 'none'

  if (!country) {
    if (visitor.ip) {
      country = await lookupCountryByIp(visitor.ip)
      if (country) {
        source = 'ip'
      }
    }
  }

  // When no country could be read here, the browser may send the one it found.
  const checked = country ?? normalizeCountryCode(request.nextUrl.searchParams.get('country'))
  const blocked = !!checked && (await getActiveBlocks()).countries.includes(checked)

  return NextResponse.json(
    {
      country,
      detected: Boolean(country),
      blocked,
      source,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    },
  )
}
