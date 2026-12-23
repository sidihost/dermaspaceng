"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { playSound } from "@/lib/notification-sound"
import { 
  Gift, 
  MessageSquare, 
  Calendar, 
  Bell, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  ChevronRight,
  RefreshCw,
  X,
  XCircle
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
  payment_reference?: string | null
  payment_method?: string | null
  payment_status?: string | null
  invoice_number?: string | null
  recipient_notified_at?: string | null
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
  const router = useRouter()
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

  // Status is plain text with a small icon (no pills), in brand tones:
  // done = brand purple, waiting = gray, declined = muted gray.
  const getStatusColor = (status: string) => {
    const colors: Record<string, { text: string; icon: React.ReactNode }> = {
      pending: { text: "text-gray-500", icon: <Clock className="w-3 h-3" /> },
      approved: { text: "text-[#7B2D8E]", icon: <CheckCircle2 className="w-3 h-3" /> },
      confirmed: { text: "text-[#7B2D8E]", icon: <CheckCircle2 className="w-3 h-3" /> },
      completed: { text: "text-[#7B2D8E]", icon: <CheckCircle2 className="w-3 h-3" /> },
      resolved: { text: "text-[#7B2D8E]", icon: <CheckCircle2 className="w-3 h-3" /> },
      rejected: { text: "text-gray-400", icon: <XCircle className="w-3 h-3" /> },
      cancelled: { text: "text-gray-400", icon: <XCircle className="w-3 h-3" /> },
      open: { text: "text-[#5A1D6A]", icon: <AlertCircle className="w-3 h-3" /> },
      processing: { text: "text-[#9B4DB0]", icon: <RefreshCw className="w-3 h-3" /> },
      in_progress: { text: "text-[#9B4DB0]", icon: <RefreshCw className="w-3 h-3" /> },
    }
    return colors[status] || colors.pending
  }

  const getTypeIcon = (type: string) => {
    const icons: Record<string, { icon: React.ReactNode; color: string }> = {
      gift_card: { icon: <Gift className="w-5 h-5" />, color: "text-[#7B2D8E] bg-[#7B2D8E]/10" },
      complaint: { icon: <MessageSquare className="w-5 h-5" />, color: "text-[#7B2D8E] bg-[#7B2D8E]/10" },
      consultation: { icon: <Calendar className="w-5 h-5" />, color: "text-[#7B2D8E] bg-[#7B2D8E]/10" },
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
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
  }

  const getTitle = (item: ActivityItem) => {
    switch (item.type) {
      case "gift_card":
        return `Gift Card Request - ₦${item.amount?.toLocaleString()}`
      case "complaint":
        return item.subject || "Support Request"
      case "consultation":
        return `Consultation - ${item.concern_type}`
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
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <div className="flex items-center justify-center py-6">
          <RefreshCw className="w-5 h-5 animate-spin text-gray-400" />
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {/* Tabs — trimmed py-3 → py-2.5 to match the tighter
            dashboard rhythm. The 2px active underline keeps the
            tab obvious even at the smaller height. */}
        <div className="flex border-b border-gray-100">
          <button
            onClick={() => setActiveTab("activity")}
            className={`flex-1 px-4 py-2.5 text-[13.5px] font-medium transition-colors ${
              activeTab === "activity"
                ? "text-[#7B2D8E] border-b-2 border-[#7B2D8E] bg-[#7B2D8E]/5"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            My Requests
          </button>
          <button
            onClick={() => setActiveTab("notifications")}
            className={`flex-1 px-4 py-2.5 text-[13.5px] font-medium transition-colors relative ${
              activeTab === "notifications"
                ? "text-[#7B2D8E] border-b-2 border-[#7B2D8E] bg-[#7B2D8E]/5"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Notifications
            {unreadCount > 0 && (
              <span
                className="ml-1.5 text-xs font-semibold text-[#7B2D8E] tabular-nums"
                aria-label={`${unreadCount} unread`}
              >
                {unreadCount}
              </span>
            )}
          </button>
        </div>

        {/* Content */}
        <div className="p-3">
          {activeTab === "activity" ? (
            allActivities.length === 0 ? (
              <div className="text-center py-6">
                <div className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2.5">
                  <Calendar className="w-5 h-5 text-gray-400" />
                </div>
                <p className="text-gray-500 text-[13.5px]">No requests yet</p>
                <p className="text-gray-400 text-[11.5px] mt-1">
                  Your gift card requests, complaints, and consultations will appear here
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {allActivities.slice(0, 5).map((item) => {
                  const typeConfig = getTypeIcon(item.type)
                  const statusConfig = getStatusColor(item.status)
                  const hasReplies = item.replies && item.replies.length > 0

                  return (
                    <button
                      key={`${item.type}-${item.id}`}
                      onClick={() => item.type === "gift_card" ? router.push(`/dashboard/gift-cards/${encodeURIComponent(item.id)}`) : setSelectedItem(item)}
                      className="w-full flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-gray-50 transition-colors text-left"
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${typeConfig.color}`}>
                        {typeConfig.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-gray-900 text-sm truncate">
                            {getTitle(item)}
                          </p>
                          <span className="text-xs text-gray-400 flex-shrink-0">
                            {formatDate(item.created_at)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`inline-flex items-center gap-1 text-xs font-medium capitalize ${statusConfig.text}`}>
                            {statusConfig.icon}
                            {item.status.replace(/_/g, " ")}
                          </span>
                          {hasReplies && (
                            <>
                              <span className="text-gray-300 text-xs" aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-xs text-[#7B2D8E]">
                                <MessageSquare className="w-3 h-3" />
                                {item.replies.length} reply
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0 mt-1" />
                    </button>
                  )
                })}
              </div>
            )
          ) : (
            notifications.length === 0 ? (
              <div className="text-center py-6">
                <div className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2.5">
                  <Bell className="w-5 h-5 text-gray-400" />
                </div>
                <p className="text-gray-500 text-[13.5px]">No notifications</p>
                <p className="text-gray-400 text-[11.5px] mt-1">
                  You&apos;ll be notified when there are updates to your requests
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {unreadCount > 0 && (
                  <button
                    onClick={markNotificationsRead}
                    className="text-[11.5px] text-[#7B2D8E] font-medium hover:underline mb-1.5"
                  >
                    Mark all as read
                  </button>
                )}
                {notifications.slice(0, 10).map((notification) => (
                  <div
                    key={notification.id}
                    className={`p-2.5 rounded-xl transition-colors ${
                      notification.is_read ? "bg-white" : "bg-[#7B2D8E]/5"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        notification.is_read ? "bg-gray-100" : "bg-[#7B2D8E]/10"
                      }`}>
                        <Bell className={`w-4 h-4 ${notification.is_read ? "text-gray-400" : "text-[#7B2D8E]"}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm ${notification.is_read ? "text-gray-600" : "text-gray-900 font-medium"}`}>
                          {notification.title}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                          {notification.message}
                        </p>
                        <p className="text-xs text-gray-400 mt-1">
                          {formatDate(notification.created_at)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>

      {/* Detail Modal */}
      {/* z-[70] keeps the sheet ABOVE the mobile bottom nav (z-50),
          which was overlapping and hiding the end of the modal content. */}
      {selectedItem && (
        <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setSelectedItem(null)} />
          <div className="relative w-full md:max-w-lg bg-white md:rounded-2xl rounded-t-3xl max-h-[85vh] overflow-hidden">
            <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-gray-900 min-w-0 break-words flex-1">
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
                <span className={`inline-flex items-center gap-1.5 text-sm font-medium capitalize ${getStatusColor(selectedItem.status).text}`}>
                  {getStatusColor(selectedItem.status).icon}
                  {selectedItem.status.replace(/_/g, " ")}
                </span>
                <span className="text-sm text-gray-400">
                  {formatDate(selectedItem.created_at)}
                </span>
              </div>

              {/* Details based on type */}
              {selectedItem.type === "gift_card" && (() => {
                const designObj = findGiftCardDesignById(selectedItem.design || selectedItem.design_name)
                return (
                <div className="bg-gray-50 rounded-xl p-4 space-y-2">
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
                        {selectedItem.font_name ? ` · ${selectedItem.font_name} font` : ""}
                      </span>
                    </div>
                  )}
                  {selectedItem.payment_status && (
                    <div className="flex justify-between gap-3">
                      <span className="text-sm text-gray-500 flex-shrink-0">Payment</span>
                      <span className="text-sm text-gray-900 capitalize text-right min-w-0">
                        {selectedItem.payment_status}
                        {selectedItem.payment_method ? ` · ${selectedItem.payment_method.replace(/_/g, " ")}` : ""}
                      </span>
                    </div>
                  )}
                  {selectedItem.invoice_number && (
                    <div className="flex justify-between gap-3">
                      <span className="text-sm text-gray-500 flex-shrink-0">Invoice</span>
                      <span className="text-sm text-gray-900 font-mono text-right min-w-0 break-all">
                        {selectedItem.invoice_number}
                      </span>
                    </div>
                  )}
                  {selectedItem.payment_reference && (
                    <div className="flex justify-between items-center gap-3 pt-1 border-t border-gray-200/70">
                      <span className="text-sm text-gray-500 flex-shrink-0">Reference</span>
                      <Link
                        href={`/dashboard/transactions/${encodeURIComponent(selectedItem.payment_reference)}`}
                        onClick={() => setSelectedItem(null)}
                        className="text-sm font-mono text-[#7B2D8E] hover:underline text-right min-w-0 break-all"
                      >
                        {selectedItem.payment_reference}
                      </Link>
                    </div>
                  )}
                </div>
                )
              })()}

              {selectedItem.type === "complaint" && (
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-sm text-gray-600 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {selectedItem.message}
                  </p>
                </div>
              )}

              {selectedItem.type === "consultation" && (
                <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-gray-500 flex-shrink-0">Concern</span>
                    <span className="text-sm text-gray-900 capitalize text-right min-w-0 break-words">{selectedItem.concern_type}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-gray-500 flex-shrink-0">Preferred Date</span>
                    <span className="text-sm text-gray-900 text-right min-w-0">
                      {new Date(selectedItem.preferred_date || "").toLocaleDateString()}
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
                        (idx === 1 && ["processing", "in_progress", "approved", "confirmed", "resolved", "completed", "rejected", "cancelled"].includes(selectedItem.status)) ||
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
                        width: ["processing", "in_progress"].includes(selectedItem.status) ? "50%" : 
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
