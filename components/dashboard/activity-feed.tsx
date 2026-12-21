"use client"

/*
 * Dashboard activity feed: the member's requests (gift cards, support,
 * consultations) and notifications from /api/user/activity, polled every
 * 30s, with a detail sheet per request.
 *
 * Strict Dermaspace visual language: brand purple (#7B2D8E), deep plum
 * (#5A1D6A), soft lilac (#FAF6FB), flat white, 1px hairlines.
 * ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 */

import { useState, useEffect, useRef } from "react"
import { playSound } from "@/lib/notification-sound"
import { 
  Gift, 
  MessageSquare, 
  Calendar, 
  Bell, 
  CheckCircle2, 
  Clock, 
  ChevronRight,
  X,
} from "lucide-react"
import { findGiftCardDesignById } from "@/lib/gift-card-templates"

interface Reply {
  id: string
  message: string
  responder_name: string
  created_at: string
}

interface ActivityItem {
  id: string
  type: "gift_card" | "complaint" | "consultation"
  status: string
  created_at: string
  replies: Reply[]
  // Gift card specific
  amount?: number
  recipient_name?: string
  occasion?: string | null
  design?: string | null
  design_name?: string | null
  font_name?: string | null
  // Complaint specific
  subject?: string
  message?: string
  priority?: string
  // Consultation specific
  concern_type?: string
  preferred_date?: string
  preferred_time?: string
}

interface Notification {
  id: string
  title: string
  message: string
  type: string
  is_read: boolean
  link: string | null
  created_at: string
}

export default function ActivityFeed() {
  const [activity, setActivity] = useState<{
    giftCardRequests: ActivityItem[]
    complaints: ActivityItem[]
    consultations: ActivityItem[]
  }>({ giftCardRequests: [], complaints: [], consultations: [] })
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<"activity" | "notifications">("activity")
  const [selectedItem, setSelectedItem] = useState<ActivityItem | null>(null)

  const lastUnreadCountRef = useRef<number | null>(null)

  useEffect(() => {
    fetchActivity()
    // Poll every 30s for new notifications while the tab is visible
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchActivity()
      }
    }, 30000)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fetchActivity = async () => {
    try {
      const res = await fetch("/api/user/activity")
      const data = await res.json()
      if (data.success) {
        setActivity(data.activity)
        setNotifications(data.notifications)

        const newUnread = data.unreadCount as number
        const prev = lastUnreadCountRef.current
        // Only chime when unread count GROWS (new notification arrived while the
        // app is open). Skip the initial hydrate so we don't chime on page load.
        if (prev !== null && newUnread > prev) {
          playSound('notify')
        }
        lastUnreadCountRef.current = newUnread
        setUnreadCount(newUnread)
      }
    } catch (error) {
      console.error("Failed to fetch activity:", error)
    } finally {
      setLoading(false)
    }
  }

  const markNotificationsRead = async () => {
    try {
      await fetch("/api/user/activity", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
      setUnreadCount(0)
    } catch (error) {
      console.error("Failed to mark notifications:", error)
    }
  }

  // Statuses read as a small dot and plain text (no pills): brand
  // purple when done, deep plum while in progress, grey otherwise.
  const getStatusColor = (status: string) => {
    const done = { dot: "bg-[#7B2D8E]", text: "text-[#7B2D8E]" }
    const closed = { dot: "bg-gray-300", text: "text-gray-500" }
    const colors: Record<string, { dot: string; text: string }> = {
      pending: { dot: "bg-white border border-gray-400", text: "text-gray-600" },
      approved: done,
      confirmed: done,
      completed: done,
      resolved: done,
      rejected: closed,
      cancelled: closed,
      open: { dot: "bg-white border border-[#7B2D8E]", text: "text-[#7B2D8E]" },
      in_progress: { dot: "bg-[#5A1D6A]", text: "text-[#5A1D6A]" },
    }
    return colors[status] || colors.pending
  }

  const StatusText = ({ status, className = "" }: { status: string; className?: string }) => {
    const c = getStatusColor(status)
    return (
      <span className={`inline-flex items-center gap-1.5 font-medium capitalize ${c.text} ${className}`}>
        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${c.dot}`} aria-hidden="true" />
        {status.replace(/_/g, " ")}
      </span>
    )
  }

  const getTypeIcon = (type: string) => {
    const tile = "text-[#7B2D8E] bg-[#FAF6FB] border border-[#7B2D8E]/15"
    const icons: Record<string, { icon: React.ReactNode; color: string }> = {
      gift_card: { icon: <Gift className="w-[18px] h-[18px]" strokeWidth={1.75} />, color: tile },
      complaint: { icon: <MessageSquare className="w-[18px] h-[18px]" strokeWidth={1.75} />, color: tile },
      consultation: { icon: <Calendar className="w-[18px] h-[18px]" strokeWidth={1.75} />, color: tile },
    }
    return icons[type] || icons.complaint
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return "Just now"
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return date.toLocaleDateString("en-NG", { month: "short", day: "numeric", timeZone: "Africa/Lagos" })
  }

  const getTitle = (item: ActivityItem) => {
    switch (item.type) {
      case "gift_card":
        return `Gift card request · ₦${item.amount?.toLocaleString("en-NG")}`
      case "complaint":
        return item.subject || "Support Request"
      case "consultation":
        return `Consultation · ${item.concern_type}`
      default:
        return "Request"
    }
  }

  // Combine all activities and sort by date
  const allActivities = [
    ...activity.giftCardRequests.map(r => ({ ...r, type: "gift_card" as const })),
    ...activity.complaints.map(r => ({ ...r, type: "complaint" as const })),
    ...activity.consultations.map(r => ({ ...r, type: "consultation" as const })),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  if (loading) {
    return (
      <section aria-label="Activity" aria-busy="true" className="bg-white rounded-[24px] border border-gray-100 p-5 lg:p-6">
        <div className="h-5 w-28 rounded-md bg-[#FAF6FB] motion-safe:animate-pulse" />
        <div className="mt-2 h-3 w-56 max-w-full rounded bg-gray-100 motion-safe:animate-pulse" />
        <div className="mt-6 divide-y divide-gray-100">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3.5 py-3.5">
              <div className="w-11 h-11 rounded-full bg-[#FAF6FB] motion-safe:animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-2/3 rounded bg-gray-100 motion-safe:animate-pulse" />
                <div className="h-3 w-1/3 rounded bg-gray-100 motion-safe:animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </section>
    )
  }

  const tabs = [
    { id: "activity" as const, label: "My requests", count: 0 },
    { id: "notifications" as const, label: "Notifications", count: unreadCount },
  ]

  return (
    <>
      <section
        aria-labelledby="activity-feed-title"
        className="bg-white rounded-[24px] border border-gray-100 overflow-hidden motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:delay-200 motion-safe:fill-mode-both"
      >
        {/* Header: title + segmented control on a hairline track */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 px-4 sm:px-5 lg:px-6 pt-5 lg:pt-6 pb-3">
          <div>
            <h2 id="activity-feed-title" className="font-serif text-[20px] font-semibold text-gray-900 leading-tight">Activity</h2>
            <p className="text-[12.5px] text-gray-500 mt-1">Requests you have made and updates from our team</p>
          </div>
          <div role="tablist" aria-label="Activity view" className="inline-flex p-1 rounded-xl border border-gray-100 bg-[#FAF6FB] self-start sm:self-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg border text-[12.5px] font-semibold transition-colors ${
                  activeTab === tab.id
                    ? "bg-white border-[#7B2D8E]/15 text-[#7B2D8E]"
                    : "border-transparent text-gray-500 hover:text-[#7B2D8E]"
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span
                    className={`text-[11.5px] font-semibold tabular-nums ${activeTab === tab.id ? "text-[#7B2D8E]" : "text-[#7B2D8E]/80"}`}
                    aria-label={`${tab.count} unread`}
                  >
                    {tab.count > 9 ? "9+" : tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="px-2 sm:px-3 lg:px-4 pb-2 lg:pb-3">
          {activeTab === "activity" ? (
            allActivities.length === 0 ? (
              <div className="mx-2 mb-2 rounded-2xl bg-[#FAF6FB] text-center px-6 py-10">
                <div className="w-12 h-12 rounded-full bg-white border border-[#7B2D8E]/15 flex items-center justify-center mx-auto mb-4">
                  <Calendar className="w-5 h-5 text-[#7B2D8E]" strokeWidth={1.75} />
                </div>
                <p className="font-serif text-gray-900 text-[18px] font-semibold">No requests yet</p>
                <p className="text-gray-500 text-[12px] mt-1 max-w-xs mx-auto">
                  Your gift card requests, complaints, and consultations will appear here
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {allActivities.slice(0, 5).map((item) => {
                  const typeConfig = getTypeIcon(item.type)
                                    const hasReplies = item.replies && item.replies.length > 0

                  return (
                    <li key={`${item.type}-${item.id}`}>
                      <button
                        onClick={() => setSelectedItem(item)}
                        className="group w-full flex items-center gap-3.5 px-2.5 py-3.5 rounded-2xl hover:bg-[#FAF6FB] transition-colors text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#7B2D8E]/40"
                      >
                        <div className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 ${typeConfig.color}`}>
                          {typeConfig.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-3">
                            <p className="font-medium text-gray-900 text-[14px] truncate first-letter:uppercase">
                              {getTitle(item)}
                            </p>
                            <span className="text-[11.5px] text-gray-400 flex-shrink-0 tabular-nums">
                              {formatDate(item.created_at)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 mt-1 text-[12px]">
                            <StatusText status={item.status} />
                            {hasReplies && (
                              <span className="inline-flex items-center gap-1 text-gray-500">
                                <span className="text-gray-300" aria-hidden="true">·</span>
                                {item.replies.length} {item.replies.length === 1 ? "reply" : "replies"}
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E] flex-shrink-0 motion-safe:transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )
          ) : (
            notifications.length === 0 ? (
              <div className="mx-2 mb-2 rounded-2xl bg-[#FAF6FB] text-center px-6 py-10">
                <div className="w-12 h-12 rounded-full bg-white border border-[#7B2D8E]/15 flex items-center justify-center mx-auto mb-4">
                  <Bell className="w-5 h-5 text-[#7B2D8E]" strokeWidth={1.75} />
                </div>
                <p className="font-serif text-gray-900 text-[18px] font-semibold">All caught up</p>
                <p className="text-gray-500 text-[12px] mt-1 max-w-xs mx-auto">
                  You&apos;ll be notified when there are updates to your requests
                </p>
              </div>
            ) : (
              <div>
                {unreadCount > 0 && (
                  <div className="flex justify-end px-2.5 pb-1">
                    <button
                      onClick={markNotificationsRead}
                      className="text-[12px] text-[#7B2D8E] font-semibold hover:text-[#5A1D6A]"
                    >
                      Mark all as read
                    </button>
                  </div>
                )}
                <ul className="divide-y divide-gray-100">
                  {notifications.slice(0, 10).map((notification) => (
                    <li
                      key={notification.id}
                      className="flex items-start gap-3.5 px-2.5 py-3.5"
                    >
                      <div className={`relative w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 border ${
                        notification.is_read ? "bg-white border-gray-100" : "bg-[#FAF6FB] border-[#7B2D8E]/15"
                      }`}>
                        <Bell className={`w-[18px] h-[18px] ${notification.is_read ? "text-gray-400" : "text-[#7B2D8E]"}`} />
                        {!notification.is_read && (
                          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#7B2D8E] border-2 border-white" aria-label="Unread" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className={`text-[13.5px] truncate ${notification.is_read ? "text-gray-600" : "text-gray-900 font-semibold"}`}>
                            {notification.title}
                          </p>
                          <span className="text-[11.5px] text-gray-400 flex-shrink-0 tabular-nums">
                            {formatDate(notification.created_at)}
                          </span>
                        </div>
                        <p className="text-[12.5px] text-gray-500 mt-0.5 line-clamp-2">
                          {notification.message}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )
          )}
        </div>
      </section>

      {/* Detail Modal */}
      {/* z-[70] keeps the sheet ABOVE the mobile bottom nav (z-50),
          which was overlapping and hiding the end of the modal content. */}
      {selectedItem && (
        <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setSelectedItem(null)} />
          <div className="relative w-full md:max-w-lg bg-white md:rounded-2xl rounded-t-3xl max-h-[85vh] overflow-hidden">
            <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between gap-3">
              <h2 className="font-serif text-[20px] font-semibold text-gray-900 min-w-0 break-words flex-1 first-letter:uppercase">
                {getTitle(selectedItem)}
              </h2>
              <button 
                onClick={() => setSelectedItem(null)} 
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 flex-shrink-0"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            <div
              className="overflow-y-auto p-5 space-y-4 overscroll-contain"
              style={{
                maxHeight: "calc(85vh - 70px)",
                // Extra bottom room so the last section (Progress) clears
                // the device gesture bar / home indicator on mobile.
                paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 2rem)",
              }}
            >
              {/* Status */}
              <div className="flex items-center gap-3">
                <StatusText status={selectedItem.status} className="text-sm" />
                <span className="text-gray-300" aria-hidden="true">·</span>
                <span className="text-sm text-gray-400">
                  {formatDate(selectedItem.created_at)}
                </span>
              </div>

              {/* Details based on type */}
              {selectedItem.type === "gift_card" && (() => {
                const designObj = findGiftCardDesignById(selectedItem.design || selectedItem.design_name)
                return (
                <div className="bg-[#FAF6FB] border border-[#7B2D8E]/10 rounded-xl p-4 space-y-2">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-gray-500 flex-shrink-0">Amount</span>
                    <span className="text-sm font-semibold text-gray-900 text-right min-w-0">
                      ₦{selectedItem.amount?.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-gray-500 flex-shrink-0">Recipient</span>
                    <span className="text-sm text-gray-900 text-right min-w-0 break-words">{selectedItem.recipient_name}</span>
                  </div>
                  {selectedItem.occasion && (
                    <div className="flex justify-between gap-3">
                      <span className="text-sm text-gray-500 flex-shrink-0">Occasion</span>
                      <span className="text-sm text-gray-900 text-right min-w-0 break-words">{selectedItem.occasion}</span>
                    </div>
                  )}
                  {(selectedItem.design_name || selectedItem.design) && (
                    <div className="flex justify-between items-center gap-3">
                      <span className="text-sm text-gray-500 flex-shrink-0">Card Style</span>
                      <span className="text-sm text-gray-900 inline-flex items-center justify-end gap-1.5 min-w-0 text-right break-words">
                        <span
                          aria-hidden="true"
                          className="w-3.5 h-2.5 rounded border border-black/15 overflow-hidden inline-flex flex-shrink-0"
                        >
                          <span className="w-3/5 h-full" style={{ backgroundColor: designObj.surfaceHex }} />
                          <span className="w-2/5 h-full" style={{ backgroundColor: designObj.accentHex }} />
                        </span>
                        {selectedItem.design_name || designObj.name}
                        {selectedItem.font_name ? ` · ${selectedItem.font_name}` : ""}
                      </span>
                    </div>
                  )}
                </div>
                )
              })()}

              {selectedItem.type === "complaint" && (
                <div className="bg-[#FAF6FB] border border-[#7B2D8E]/10 rounded-xl p-4">
                  <p className="text-sm text-gray-600 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {selectedItem.message}
                  </p>
                </div>
              )}

              {selectedItem.type === "consultation" && (
                <div className="bg-[#FAF6FB] border border-[#7B2D8E]/10 rounded-xl p-4 space-y-2">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-gray-500 flex-shrink-0">Concern</span>
                    <span className="text-sm text-gray-900 capitalize text-right min-w-0 break-words">{selectedItem.concern_type}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-gray-500 flex-shrink-0">Preferred Date</span>
                    <span className="text-sm text-gray-900 text-right min-w-0">
                      {new Date(selectedItem.preferred_date || "").toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" })}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-gray-500 flex-shrink-0">Preferred Time</span>
                    <span className="text-sm text-gray-900 text-right min-w-0">{selectedItem.preferred_time}</span>
                  </div>
                </div>
              )}

              {/* Replies */}
              {selectedItem.replies && selectedItem.replies.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-900 mb-3">Responses</h3>
                  <div className="space-y-3">
                    {selectedItem.replies.map((reply) => (
                      <div key={reply.id} className="bg-[#7B2D8E]/5 border border-[#7B2D8E]/10 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-[#7B2D8E]">
                            {reply.responder_name}
                          </span>
                          <span className="text-xs text-gray-400">
                            {formatDate(reply.created_at)}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 whitespace-pre-wrap">
                          {reply.message}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Progress indicator */}
              <div className="pt-4 border-t border-gray-100">
                <h3 className="text-sm font-medium text-gray-900 mb-3">Progress</h3>
                <div className="relative">
                  <div className="flex items-center justify-between">
                    {["Submitted", "In Review", "Responded"].map((step, idx) => {
                      const isCompleted = (
                        (idx === 0) ||
                        (idx === 1 && ["in_progress", "approved", "confirmed", "resolved", "completed", "rejected", "cancelled"].includes(selectedItem.status)) ||
                        (idx === 2 && ["approved", "confirmed", "resolved", "completed", "rejected", "cancelled"].includes(selectedItem.status))
                      )
                      return (
                        <div key={step} className="flex flex-col items-center flex-1">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                            isCompleted ? "bg-[#7B2D8E] text-white" : "bg-gray-100 text-gray-400"
                          }`}>
                            {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : <span className="text-xs">{idx + 1}</span>}
                          </div>
                          <span className={`text-xs mt-2 ${isCompleted ? "text-[#7B2D8E] font-medium" : "text-gray-400"}`}>
                            {step}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="absolute top-4 left-[16%] right-[16%] h-0.5 bg-gray-200 -z-10">
                    <div 
                      className="h-full bg-[#7B2D8E] transition-all"
                      style={{ 
                        width: ["in_progress"].includes(selectedItem.status) ? "50%" : 
                               ["approved", "confirmed", "resolved", "completed", "rejected", "cancelled"].includes(selectedItem.status) ? "100%" : "0%" 
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
