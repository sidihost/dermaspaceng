/** Test-only entry: actual admin components + synthetic API data, never a site route. */
import React from 'react'
import { createRoot } from 'react-dom/client'
import AdminSidebar from '@/components/admin/sidebar'
import { AdminMainShell } from '@/components/admin/admin-main-shell'
import { RecordingsList } from '@/components/admin/recordings/recordings-list'
import { RecordingDetail } from '@/components/admin/recordings/recording-detail'
import { RecordingSettings } from '@/components/admin/recordings/recording-settings'
// @ts-expect-error Local proof server resolves the recorded merge-base source.
import BeforeHistory from '@replay-test-before'

const path = location.pathname
createRoot(document.getElementById('app')!).render(<div className="min-h-screen bg-gray-50">
  <AdminSidebar userRole="admin" userName="Demo Admin" userAvatar={null} />
  <AdminMainShell>{path === '/before' ? <BeforeHistory /> : path.endsWith('/settings') ? <RecordingSettings /> : /\/recordings\/[a-f0-9-]+$/.test(path) ? <RecordingDetail /> : <RecordingsList />}</AdminMainShell>
</div>)
