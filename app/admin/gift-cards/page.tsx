'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Gift, ChevronLeft, ChevronRight, Printer, QrCode } from 'lucide-react'
import {
  findGiftCardDesignById,
  findGiftCardFontById,
  getGiftCardOccasionMeta,
} from '@/lib/gift-card-templates'
import { GiftCardVerifyDialog } from '@/components/gift-cards/gift-card-verify-dialog'

interface GiftCardRequest {
  id: number | string
  user_id: string | null
  amount: number
  design: string
  design_name: string
  occasion: string
  font?: string | null
  font_name?: string | null
  recipient_name: string
  recipient_email: string
  recipient_phone: string
  sender_name: string
  sender_email: string
  personal_message: string
  delivery_method: string
  delivery_date: string
  status: string
  assigned_to: string | null
  assigned_first_name: string | null
  assigned_last_name: string | null
  notes: string | null
  payment_status?: string | null
  recipient_notified_at?: string | null
  verification_code?: string | null
  used_at?: string | null
  created_at: string
}

interface Pagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

// Brand-aligned, muted status colors. Uses Dermaspace purple across
// completed and in-progress states, soft emerald for approved, amber for
// pending, and neutral gray for rejected.
const statusColors: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  processing: 'bg-[#7B2D8E]/8 text-[#7B2D8E] border-[#7B2D8E]/20',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-gray-100 text-gray-600 border-gray-200',
  completed: 'bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/20',
}

export default function GiftCardsPage() {
  const router = useRouter()
  const [requests, setRequests] = useState<GiftCardRequest[]>([])
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 })
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const fetchRequests = useCallback(async () => {
    setLoading(true)
    setFetchError('')
    try {
      const params = new URLSearchParams({
        page: pagination.page.toString(),
        limit: pagination.limit.toString(),
      })
      if (statusFilter) {
        params.set('status', statusFilter)
      }
      const res = await fetch(`/api/admin/gift-cards?${params}`, {
        cache: 'no-store',
        credentials: 'include',
      })
      if (res.ok) {
        const data = await res.json()
        setRequests(data.requests || [])
        setPagination(data.pagination)
        setStatusCounts(data.statusCounts || {})
      } else {
        const body = await res.json().catch(() => ({}))
        setFetchError(body?.error || 'Could not load gift card requests.')
      }
    } catch (error) {
      console.error('Failed to fetch requests:', error)
      setFetchError('Network error while loading gift card requests.')
    } finally {
      setLoading(false)
    }
  }, [pagination.page, pagination.limit, statusFilter])

  useEffect(() => {
    fetchRequests()
  }, [fetchRequests])

  const totalValue = requests.reduce((sum, r) => sum + r.amount, 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Gift card requests</h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage gift card orders, download CR80 print-ready PDFs, and verify QR codes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <GiftCardVerifyDialog userRole="admin" />
          <Link
            href="/admin/gift-cards/verify"
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-[#7B2D8E]/30 bg-white text-xs font-semibold text-[#7B2D8E] hover:bg-[#FAF6FB] transition-colors whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Admin Verifier</span>
          </Link>
        </div>
      </div>

      {fetchError && (
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-sm text-gray-700">{fetchError}</p>
          <button
            type="button"
            onClick={() => void fetchRequests()}
            className="text-xs font-semibold text-[#7B2D8E] hover:underline shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {['pending', 'processing', 'approved', 'rejected', 'completed'].map((status) => (
          <button
            key={status}
            onClick={() => {
              setStatusFilter(statusFilter === status ? '' : status)
              setPagination(p => ({ ...p, page: 1 }))
            }}
            className={`p-3 rounded-lg border transition-all ${
              statusFilter === status 
                ? 'border-[#7B2D8E] bg-[#7B2D8E]/5' 
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <p className="text-xl font-bold text-gray-900">{statusCounts[status] || 0}</p>
            <p className="text-xs text-gray-500 capitalize">{status}</p>
          </button>
        ))}
      </div>

      {/* Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">All Requests</CardTitle>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Gift className="w-4 h-4" />
            <span className="tabular-nums">Total Value: ₦{totalValue.toLocaleString()}</span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin w-6 h-6 border-3 border-[#7B2D8E] border-t-transparent rounded-full" />
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center py-12">
              <Gift className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">No gift card requests found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Recipient</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Chosen Style</TableHead>
                  <TableHead>Occasion</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => {
                  const chosenDesign = findGiftCardDesignById(request.design || request.design_name)
                  const chosenFont = findGiftCardFontById(request.font)
                  const occasionMeta = getGiftCardOccasionMeta(request.occasion)
                  const isDownload = (request.delivery_method || '').toLowerCase() === 'download'
                  return (
                    <TableRow
                      key={request.id}
                      onClick={() => router.push(`/admin/gift-cards/${request.id}`)}
                      className="cursor-pointer hover:bg-[#7B2D8E]/5 transition-colors"
                    >
                      <TableCell>
                        <div>
                          <p className="font-medium text-gray-900">{request.recipient_name}</p>
                          <p className="text-sm text-gray-500">From: {request.sender_name}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="font-semibold text-[#7B2D8E] tabular-nums">
                          ₦{request.amount.toLocaleString()}
                        </span>
                        {request.payment_status && (
                          <p className="text-[11px] text-gray-500 capitalize mt-0.5">
                            {request.payment_status}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 min-w-[140px]">
                          <span
                            aria-hidden="true"
                            className="w-5 h-3.5 rounded border border-black/15 flex-shrink-0 overflow-hidden flex"
                          >
                            <span className="w-3/5 h-full" style={{ backgroundColor: chosenDesign.surfaceHex }} />
                            <span className="w-2/5 h-full" style={{ backgroundColor: chosenDesign.accentHex }} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-gray-900 truncate">
                              {request.design_name || chosenDesign.name}
                            </p>
                            <p className="text-[11px] text-gray-500 truncate">
                              {request.font_name || chosenFont.name} font
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="text-sm font-medium text-gray-800">
                            {request.occasion || 'Standard'}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            {occasionMeta.editionLabel}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <Badge variant="outline" className={statusColors[request.status] || statusColors.pending}>
                            {request.status || 'pending'}
                          </Badge>
                          <p className="text-[11px] text-gray-500">
                            {request.recipient_notified_at
                              ? 'Recipient emailed'
                              : isDownload
                                ? 'Digital download'
                                : 'Pending email'}
                          </p>
                          {request.used_at && (
                            <p className="text-[11px] font-semibold text-[#5A1D6A]">
                              Used {new Date(request.used_at).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <span className="text-sm text-gray-500 block">
                            {new Date(request.created_at).toLocaleDateString()}
                          </span>
                          {request.verification_code && (
                            <span className="font-mono text-[10px] text-gray-500 block">
                              {request.verification_code}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7B2D8E]">
                          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                          <ChevronRight className="w-4 h-4 text-gray-300" />
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200">
            <p className="text-sm text-gray-500">
              Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
              {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                disabled={pagination.page === 1}
                className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm text-gray-600">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                disabled={pagination.page === pagination.totalPages}
                className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
