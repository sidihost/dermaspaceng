'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import HCaptcha from '@hcaptcha/react-hcaptcha'
import { 
  ArrowLeft, Ticket, Send, Clock, 
  Check, AlertCircle, ChevronRight, Plus, Loader2,
  Tag, Calendar, Search, MessageSquare
} from 'lucide-react'
import { useFeatureFlag } from '@/lib/use-feature-flag'
import { formatAccountSubtitle, getVisibleEmail } from '@/lib/auth-onboarding'
import { clearCachedUser } from '@/lib/auth-cache'

interface UserData {
  id: string
  firstName: string
  lastName: string
  email: string
  username?: string | null
  xUsername?: string | null
  emailIsPlaceholder?: boolean
  phone?: string
  avatarUrl?: string | null
}

interface SupportTicket {
  id: number
  ticket_id: string
  category: string
  subject: string
  message: string
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  created_at: string
  updated_at: string
  unread_reply_count?: number
}

const TICKET_CATEGORIES = [
  { value: 'booking', label: 'Booking Inquiry' },
  { value: 'treatment', label: 'Treatment Questions' },
  { value: 'account', label: 'Account Help' },
  { value: 'payment', label: 'Payment/Billing' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'other', label: 'Other' }
]

const STATUS_CONFIG = {
  open: { label: 'Open', color: 'bg-[#7B2D8E]/10 text-[#7B2D8E]' },
  in_progress: { label: 'In Progress', color: 'bg-derma-200 text-derma-900 font-semibold' },
  // Resolved keeps the brand purple (no green) so the list reads as
  // one coherent Dermaspace state set instead of importing a
  // generic "success green" from another product.
  resolved: { label: 'Resolved', color: 'bg-[#7B2D8E] text-white' },
  closed: { label: 'Closed', color: 'bg-gray-100 text-gray-600' }
}

// Priority is rendered as a pill so the meta row stays scannable on
// narrow phones where "High Priority" would otherwise wrap onto two
// lines. Each tier has a soft background so the pill sits flat
// against the card without competing with the status chip above.
const PRIORITY_CONFIG = {
  low: { label: 'Low', color: 'text-gray-600 bg-gray-100' },
  medium: { label: 'Medium', color: 'text-[#7B2D8E] bg-[#7B2D8E]/10' },
  high: { label: 'High', color: 'text-derma-900 bg-derma-200 font-semibold' },
  urgent: { label: 'Urgent', color: 'text-derma-950 bg-derma-200 font-semibold' }
}

export default function SupportPage() {
  const router = useRouter()
  const captchaRef = useRef<HCaptcha>(null)
  const liveChatEnabled = useFeatureFlag('live_chat')
  
  const [isLoading, setIsLoading] = useState(true)
  const [user, setUser] = useState<UserData | null>(null)
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [activeView, setActiveView] = useState<'list' | 'new'>('list')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  
  // Form state
  const [category, setCategory] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [priority, setPriority] = useState('medium')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitSuccess, setSubmitSuccess] = useState<{ ticketId: string } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const init = async () => {
      try {
        const reqOpts: RequestInit = { credentials: 'include', cache: 'no-store' }
        // Check auth
        const authRes = await fetch('/api/auth/me', reqOpts)
        if (authRes.status === 401) {
          clearCachedUser()
          router.replace('/signin?redirect=/dashboard/support')
          return
        }
        if (!authRes.ok) {
          return
        }
        const authData = await authRes.json()
        if (!authData?.user) {
          clearCachedUser()
          router.replace('/signin?redirect=/dashboard/support')
          return
        }
        setUser(authData.user)

        // Fetch tickets
        const ticketsRes = await fetch('/api/tickets', reqOpts)
        if (ticketsRes.ok) {
          const ticketsData = await ticketsRes.json()
          setTickets(ticketsData.tickets || [])
        }
      } catch (err) {
        console.error('[support] init error:', err)
      } finally {
        setIsLoading(false)
      }
    }
    init()
  }, [router])

  const handleCaptchaVerify = (token: string) => {
    setCaptchaToken(token)
    setError('')
  }

  const handleCaptchaExpire = () => {
    setCaptchaToken(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!captchaToken) {
      setError('Please complete the captcha verification')
      return
    }

    setIsSubmitting(true)
    
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          subject,
          message,
          priority
        })
      })
      
      const data = await res.json()
      
      if (res.ok) {
        setSubmitSuccess({ ticketId: data.ticketId })
        // Refresh tickets list
        const ticketsRes = await fetch('/api/tickets')
        if (ticketsRes.ok) {
          const ticketsData = await ticketsRes.json()
          setTickets(ticketsData.tickets || [])
        }
      } else {
        setError(data.error || 'Something went wrong. Please try again.')
        captchaRef.current?.resetCaptcha()
        setCaptchaToken(null)
      }
    } catch {
      setError('Something went wrong. Please try again.')
      captchaRef.current?.resetCaptcha()
      setCaptchaToken(null)
    } finally {
      setIsSubmitting(false)
    }
  }

  const resetForm = () => {
    setCategory('')
    setSubject('')
    setMessage('')
    setPriority('medium')
    setCaptchaToken(null)
    setSubmitSuccess(null)
    setActiveView('list')
  }

  const filteredTickets = statusFilter === 'all' 
    ? tickets 
    : tickets.filter(t => t.status === statusFilter)

  // Compact date format for the list view — just "19 Apr 2026" so the
  // meta row never has to wrap. The detail page still shows the full
  // timestamp with hours / minutes when the user opens a ticket.
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  if (isLoading) {
    return (
      <>
        <Header />
        <main className="bg-gray-50 pt-2">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-[#7B2D8E]" />
          </div>
        </main>
        <Footer />
      </>
    )
  }

  return (
    <>
      <Header />
      <main className="bg-gray-50 pb-4">
        <div className="max-w-4xl mx-auto px-3 sm:px-6">
          {/* Header — kept compact so the ticket list starts as close
              to the top as possible. The back button and title share a
              single row instead of stacking. */}
          <div className="flex items-center gap-2 py-3 sm:py-4">
            <Link
              href="/dashboard"
              className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
              aria-label="Back to dashboard"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-xl font-semibold text-gray-900 leading-tight tracking-tight">
                Support
              </h1>
              <p className="text-[12px] text-gray-500 leading-tight">
                Get help or track your tickets
              </p>
            </div>
            {liveChatEnabled && (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('openLiveChat', {
                      detail: { topic: 'Customer Support' },
                    }),
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#7B2D8E]/30 bg-white text-[#7B2D8E] text-[13px] font-medium rounded-xl hover:bg-[#7B2D8E]/5 transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span className="hidden sm:inline">Talk to an Agent</span>
              </button>
            )}
            <button
              onClick={() => {
                setSubmitSuccess(null)
                setActiveView('new')
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#7B2D8E] text-white text-[13px] font-medium rounded-xl hover:bg-[#6B2278] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">New Ticket</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>

          {/* Stat strip — Linear / Intercom-style status overview that
              sits above the list. Quietly summarizes the user's
              tickets without competing with the conversation rows. */}
          {tickets.length > 0 && activeView === 'list' && (
            <div className="grid grid-cols-4 gap-2 mb-3">
              {[
                { key: 'all', label: 'All', count: tickets.length },
                {
                  key: 'open',
                  label: 'Open',
                  count: tickets.filter((t) => t.status === 'open').length,
                },
                {
                  key: 'in_progress',
                  label: 'Active',
                  count: tickets.filter((t) => t.status === 'in_progress').length,
                },
                {
                  key: 'resolved',
                  label: 'Resolved',
                  count: tickets.filter((t) => t.status === 'resolved').length,
                },
              ].map((s) => {
                const active = statusFilter === s.key
                return (
                  <button
                    key={s.key}
                    onClick={() => setStatusFilter(s.key)}
                    className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${
                      active
                        ? 'border-[#7B2D8E] bg-[#7B2D8E]/5'
                        : 'border-gray-100 bg-white hover:border-[#7B2D8E]/30'
                    }`}
                  >
                    <p className={`text-[18px] sm:text-xl font-semibold leading-none ${active ? 'text-[#7B2D8E]' : 'text-gray-900'}`}>
                      {s.count}
                    </p>
                    <p className="text-[10.5px] sm:text-[11px] mt-1 font-medium uppercase tracking-[0.1em] text-gray-500">
                      {s.label}
                    </p>
                  </button>
                )
              })}
            </div>
          )}

          {/* AI Help Center entry point — fast self-serve answers before
              opening a ticket. Brand-styled, flat surface, no gradient. */}
          <Link
            href="/dashboard/help"
            className="group mb-4 flex items-center gap-3 rounded-2xl border border-[#7B2D8E]/30 bg-[#7B2D8E]/5 px-4 py-3.5 transition-colors hover:bg-[#7B2D8E]/10"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7B2D8E] text-white">
              <Search className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-gray-900">
                Ask the Help Center
              </span>
              <span className="block text-[13px] text-gray-500">
                Get instant answers to common questions
              </span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#7B2D8E]/50 transition-all group-hover:translate-x-0.5 group-hover:text-[#7B2D8E]" />
          </Link>

          {/* Main Content */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {/* Segmented control — quieter than the previous full-width
                tab strip and gives a clearer "selected" state. The
                "New Ticket" button in the header drives the new-ticket
                view, so this control's only job is switching the
                inner pane between list and new-form when you cancel. */}
            <div className="flex items-center gap-2 px-3 sm:px-4 pt-3 pb-2 border-b border-gray-100">
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-gray-100">
                <button
                  onClick={() => setActiveView('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium rounded-lg transition-all ${
                    activeView === 'list'
                      ? 'bg-white text-[#7B2D8E] border border-gray-200'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <Ticket className="w-3.5 h-3.5" />
                  My Tickets
                  {tickets.length > 0 && (
                    <span className={`ml-0.5 px-1.5 text-[10px] font-semibold rounded-full ${
                      activeView === 'list' ? 'bg-[#7B2D8E]/10 text-[#7B2D8E]' : 'bg-gray-200 text-gray-600'
                    }`}>
                      {tickets.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => {
                    setSubmitSuccess(null)
                    setActiveView('new')
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium rounded-lg transition-all ${
                    activeView === 'new'
                      ? 'bg-white text-[#7B2D8E] border border-gray-200'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Ticket
                </button>
              </div>
            </div>

            <div className="p-3 sm:p-4">
              {/* Ticket List View */}
              {activeView === 'list' && (
                <div>
                  {filteredTickets.length === 0 ? (
                    <div className="text-center py-6">
                      <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                        <Ticket className="w-7 h-7 text-gray-400" />
                      </div>
                      <h3 className="text-base font-medium text-gray-900 mb-1">
                        {tickets.length === 0 ? 'No tickets yet' : 'No matching tickets'}
                      </h3>
                      <p className="text-sm text-gray-500 mb-4">
                        {tickets.length === 0 
                          ? 'Submit a ticket to get help from our support team'
                          : 'Try adjusting your filter'
                        }
                      </p>
                      {tickets.length === 0 && (
                        <button
                          onClick={() => setActiveView('new')}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-[#7B2D8E] text-white text-sm font-medium rounded-lg hover:bg-[#6B2278] transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                          Create Ticket
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredTickets.map((ticket) => {
                        const unread = ticket.unread_reply_count || 0
                        return (
                        <Link
                          key={ticket.id}
                          href={`/dashboard/support/${ticket.ticket_id}`}
                          className={`group block px-4 py-3.5 border rounded-xl transition-colors cursor-pointer relative ${
                            unread > 0
                              ? 'border-[#7B2D8E]/40 bg-[#7B2D8E]/5 hover:bg-[#7B2D8E]/10'
                              : 'border-gray-100 hover:border-[#7B2D8E]/30 hover:bg-[#7B2D8E]/[0.03]'
                          }`}
                        >
                          {/* Unread indicator bar on the left edge — same brand
                              accent as the status chip so the visual language
                              stays cohesive even at a glance. */}
                          {unread > 0 && (
                            <span
                              className="absolute left-0 top-3.5 bottom-3.5 w-1 rounded-r-full bg-[#7B2D8E]"
                              aria-hidden="true"
                            />
                          )}

                          {/* Top row: ID + status pills on the left, chevron on
                              the right. The ticket ID stays on its own line
                              when the card is narrow so the truncation rules
                              for the subject/preview below remain predictable. */}
                          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                            <span className="text-[11px] font-mono text-[#7B2D8E] bg-[#7B2D8E]/10 px-2 py-0.5 rounded">
                              {ticket.ticket_id}
                            </span>
                            <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_CONFIG[ticket.status].color}`}>
                              {STATUS_CONFIG[ticket.status].label}
                            </span>
                            {unread > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#7B2D8E] text-white">
                                <span className="w-1.5 h-1.5 rounded-full bg-white/80" />
                                {unread} new
                              </span>
                            )}
                            <ChevronRight className="w-4 h-4 text-[#7B2D8E]/40 ml-auto shrink-0 group-hover:text-[#7B2D8E] group-hover:translate-x-0.5 transition-all" />
                          </div>

                          {/* Subject + preview. The subject is the primary
                              hierarchy on the card so it gets the heaviest
                              weight; the preview is single-line on phones to
                              keep the card height predictable across the
                              list and only expands to two lines on tablet+. */}
                          <h4 className={`truncate text-[15px] mb-1 ${unread > 0 ? 'font-semibold text-gray-900' : 'font-medium text-gray-900'}`}>
                            {ticket.subject}
                          </h4>
                          <p className="text-[13px] text-gray-500 line-clamp-1 sm:line-clamp-2 mb-2.5">
                            {ticket.message}
                          </p>

                          {/* Meta row — category + date on the left, priority
                              pill on the right. Switched away from the old
                              "High Priority" text label because long words
                              wrapped on narrow phones, breaking the row into
                              two lines and visually inflating every card. */}
                          <div className="flex items-center justify-between gap-2 text-[11px] text-gray-400">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="inline-flex items-center gap-1 truncate">
                                <Tag className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{ticket.category}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 shrink-0">
                                <Calendar className="w-3 h-3" aria-hidden="true" />
                                {formatDate(ticket.created_at)}
                              </span>
                            </div>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide shrink-0 ${PRIORITY_CONFIG[ticket.priority].color}`}>
                              {PRIORITY_CONFIG[ticket.priority].label}
                            </span>
                          </div>
                        </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* New Ticket View */}
              {activeView === 'new' && (
                <div>
                  {submitSuccess ? (
                    <div className="text-center py-4">
                      <div className="w-14 h-14 bg-[#7B2D8E]/10 rounded-full flex items-center justify-center mx-auto mb-3">
                        <Check className="w-7 h-7 text-[#7B2D8E]" />
                      </div>
                      <h3 className="text-base font-semibold text-gray-900 mb-1">Ticket Submitted!</h3>
                      <p className="text-sm text-gray-600 mb-2">
                        Your ticket ID is:
                      </p>
                      <p className="text-lg font-mono font-semibold text-[#7B2D8E] mb-3">
                        {submitSuccess.ticketId}
                      </p>
                      <p className="text-sm text-gray-500 mb-4">
                        {getVisibleEmail(user)
                          ? `We've sent a confirmation to ${getVisibleEmail(user)}. Our team will respond within 24-48 hours.`
                          : 'Our team will respond to your ticket within 24-48 hours.'}
                      </p>
                      <div className="flex items-center justify-center gap-3">
                        <Link
                          href={`/dashboard/support/${submitSuccess.ticketId}`}
                          className="px-4 py-2 bg-[#7B2D8E] text-white text-sm font-medium rounded-lg hover:bg-[#6B2278] transition-colors"
                        >
                          View Ticket
                        </Link>
                        <button
                          onClick={resetForm}
                          className="px-4 py-2 border border-gray-200 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          All Tickets
                        </button>
                        <button
                          onClick={() => {
                            setCategory('')
                            setSubject('')
                            setMessage('')
                            setPriority('medium')
                            setCaptchaToken(null)
                            setSubmitSuccess(null)
                          }}
                          className="px-4 py-2 border border-gray-200 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          New Ticket
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* User Info Display */}
                      <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg mb-4">
                        <div className="w-10 h-10 rounded-full bg-[#7B2D8E] flex items-center justify-center text-white text-sm font-medium overflow-hidden">
                          {user?.avatarUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={user.avatarUrl}
                              alt=""
                              aria-hidden="true"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <>{user?.firstName?.[0]}{user?.lastName?.[0]}</>
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{user?.firstName} {user?.lastName}</p>
                          <p className="text-xs text-gray-500">{formatAccountSubtitle(user)}</p>
                        </div>
                      </div>

                      <form onSubmit={handleSubmit} className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                              Category <span className="text-derma-500">*</span>
                            </label>
                            <select
                              value={category}
                              onChange={(e) => setCategory(e.target.value)}
                              required
                              className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none transition-all"
                            >
                              <option value="">Select a category</option>
                              {TICKET_CATEGORIES.map((cat) => (
                                <option key={cat.value} value={cat.value}>{cat.label}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                              Priority
                            </label>
                            <select
                              value={priority}
                              onChange={(e) => setPriority(e.target.value)}
                              className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none transition-all"
                            >
                              <option value="low">Low</option>
                              <option value="medium">Medium</option>
                              <option value="high">High</option>
                              <option value="urgent">Urgent</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                            Subject <span className="text-derma-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none transition-all"
                            placeholder="Brief description of your issue"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                            Message <span className="text-derma-500">*</span>
                          </label>
                          <textarea
                            required
                            rows={4}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none transition-all resize-none"
                            placeholder="Please describe your issue in detail. Include any relevant information like booking IDs, dates, or error messages."
                          />
                        </div>

                        {/* hCaptcha */}
                        <div className="flex justify-center overflow-x-auto">
                          <HCaptcha
                            ref={captchaRef}
                            sitekey={process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY || "10000000-ffff-ffff-ffff-000000000001"}
                            onVerify={handleCaptchaVerify}
                            onExpire={handleCaptchaExpire}
                            theme="light"
                          />
                        </div>

                        {error && (
                          <div className="p-3 bg-[#7B2D8E]/5 border border-[#7B2D8E]/20 rounded-lg text-sm text-[#7B2D8E] flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            {error}
                          </div>
                        )}

                        <div className="flex items-center gap-2 p-3 bg-[#7B2D8E]/5 border border-[#7B2D8E]/10 rounded-lg">
                          <Clock className="w-4 h-4 text-[#7B2D8E] shrink-0" />
                          <p className="text-xs text-[#7B2D8E]">
                            Our typical response time is 24-48 hours. For urgent matters, please call us directly.
                          </p>
                        </div>

                        <button
                          type="submit"
                          disabled={isSubmitting || !captchaToken}
                          className="w-full py-3 bg-[#7B2D8E] text-white text-sm font-semibold rounded-lg hover:bg-[#6B2278] transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Submitting...
                            </>
                          ) : (
                            <>
                              <Send className="w-4 h-4" />
                              Submit Ticket
                            </>
                          )}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
