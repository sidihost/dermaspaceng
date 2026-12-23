// ---------------------------------------------------------------------------
// /maintenance: what the public sees while an admin has maintenance switched
// on. The middleware redirects every non-admin page request here.
//
// Shares SystemScene with /offline and the error page, so the three read as
// one family. No logo and no client-side code: "Try again" is a plain link
// that reloads through the middleware. Settings are read on each request, so
// an updated message shows without a deploy.
// ---------------------------------------------------------------------------

import { RefreshCw } from 'lucide-react'
import { SystemScene, sceneButton } from '@/components/shared/system-scene'
import { getMaintenance } from '@/lib/app-settings'
import { giftCardArtSrc } from '@/lib/gift-card-art'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function formatEta(iso: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  return d.toLocaleString('en-NG', {
    weekday: 'long',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
    timeZoneName: 'short',
  })
}

export default async function MaintenancePage() {
  const settings = await getMaintenance()
  const eta = formatEta(settings.eta)

  return (
    <main>
      <SystemScene
        artSrc={giftCardArtSrc('self-care')}
        status="Maintenance"
        title="We’ll be right back"
        description={settings.message}
        note={
          eta ? (
            <p className="mt-6 text-sm text-[#E9D5FF]">
              Back by
              <span className="mt-1 block text-2xl font-semibold tracking-tight text-white tabular-nums">{eta}</span>
            </p>
          ) : null
        }
        actions={
          <a href="/" className={sceneButton.primary}>
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
            Try again
          </a>
        }
      />
    </main>
  )
}
