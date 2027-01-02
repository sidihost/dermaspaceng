import { Suspense } from 'react'
import { RecordingsList } from '@/components/admin/recordings/recordings-list'
export default function RecordingsPage() {
  return <Suspense fallback={<p role="status">Loading recordings…</p>}><RecordingsList /></Suspense>
}
