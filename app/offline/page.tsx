import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Metadata } from 'next'
import OfflineContent from './offline-content'

export const metadata: Metadata = {
  title: 'Offline | Dermaspace',
  description: 'You are currently offline',
}

// The service worker caches only this page's HTML, so its artwork travels
// inside it. Built once: the page must stay static.
export const dynamic = 'force-static'

const art = `data:image/webp;base64,${readFileSync(
  join(process.cwd(), 'public/images/system/offline.webp'),
).toString('base64')}`

export default function OfflinePage() {
  return <OfflineContent artSrc={art} />
}
