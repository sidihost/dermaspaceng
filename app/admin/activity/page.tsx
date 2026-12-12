"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  Activity,
  Search,
  Filter,
  User,
  Gift,
  MessageSquare,
  Calendar,
  FileText,
  UserPlus,
  Edit,
  Trash2,
  Eye,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronRight as ChevronRightIcon,
  KeyRound,
  ShieldAlert,
  LogIn,
  LogOut,
  Globe,
  Smartphone,
  Monitor,
  ShieldCheck,
  Mail,
  CreditCard,
  Headphones,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ChevronDown,
  ArrowUpRight,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type {
  SignupJourneyStats,
  SignupJourneySummary,
} from "@/lib/signup-journey-helpers"

interface ActivityItem {
  id: string
  actor_id: string | null
  staff_id?: string | null
  actor_name: string
  actor_role: string
  action: string
  action_raw?: string
  entity_type: string
  entity_id: string | null
  details: string
  created_at: string
}

interface StaffMemberOption {
  id: string
  name: string
  role: string
}

interface LoginItem {
  id: number
  eventType: string
  userId: string | null
  userName: string
  userEmail: string | null
  userRole: string | null
  ipAddress: string | null
  userAgent: string | null
  eventData: Record<string, unknown>
  createdAt: string
}

const actionIcons: Record<string, React.ReactNode> = {
  create: <UserPlus className="h-4 w-4" />,
  update: <Edit className="h-4 w-4" />,
  delete: <Trash2 className="h-4 w-4" />,
  view: <Eye className="h-4 w-4" />,
  reply: <MessageSquare className="h-4 w-4" />,
  status_change: <RefreshCw className="h-4 w-4" />,
  email: <Mail className="h-4 w-4" />,
  payment: <CreditCard className="h-4 w-4" />,
}

const entityIcons: Record<string, React.ReactNode> = {
  user: <User className="h-4 w-4" />,
  gift_card: <Gift className="h-4 w-4" />,
  complaint: <MessageSquare className="h-4 w-4" />,
  ticket: <MessageSquare className="h-4 w-4" />,
  consultation: <Calendar className="h-4 w-4" />,
  booking: <Calendar className="h-4 w-4" />,
  survey: <FileText className="h-4 w-4" />,
  transaction: <CreditCard className="h-4 w-4" />,
  email: <Mail className="h-4 w-4" />,
  live_chat: <Headphones className="h-4 w-4" />,
}

const actionColors: Record<string, string> = {
  create: "bg-[#7B2D8E] text-white border-[#7B2D8E]",
  update: "bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/20",
  delete: "bg-white text-[#5A1D6A] border-[#5A1D6A]/35",
  view: "bg-gray-50 text-gray-500 border-gray-200",
  reply: "bg-[#7B2D8E] text-white border-[#7B2D8E]",
  status_change: "bg-[#7B2D8E]/[0.06] text-[#7B2D8E] border-[#7B2D8E]/20",
  email: "bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/25",
  payment: "bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/25",
}

const loginEventColors: Record<string, string> = {
  signin: "bg-[#7B2D8E] text-white border-[#7B2D8E]",
  signin_failed: "bg-white text-[#5A1D6A] border-[#5A1D6A]/35",
  signup: "bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/25",
  logout: "bg-gray-50 text-gray-500 border-gray-200",
  password_change: "bg-[#7B2D8E]/[0.06] text-[#7B2D8E] border-[#7B2D8E]/20",
  password_reset_requested: "bg-[#7B2D8E]/[0.06] text-[#7B2D8E] border-[#7B2D8E]/20",
  role_change: "bg-[#7B2D8E]/[0.15] text-[#7B2D8E] border-[#7B2D8E]/30",
  "2fa_enabled": "bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/25",
  "2fa_disabled": "bg-white text-[#5A1D6A] border-[#5A1D6A]/35",
}

const loginEventIcons: Record<string, React.ReactNode> = {
  signin: <LogIn className="h-4 w-4" />,
  signin_failed: <ShieldAlert className="h-4 w-4" />,
  signup: <UserPlus className="h-4 w-4" />,
  logout: <LogOut className="h-4 w-4" />,
  password_change: <KeyRound className="h-4 w-4" />,
  password_reset_requested: <KeyRound className="h-4 w-4" />,
  role_change: <ShieldCheck className="h-4 w-4" />,
  "2fa_enabled": <ShieldCheck className="h-4 w-4" />,
  "2fa_disabled": <ShieldAlert className="h-4 w-4" />,
}

function deviceFromUA(ua: string | null): { label: string; Icon: typeof Monitor } {
  if (!ua) return { label: "Unknown", Icon: Globe }
  const lower = ua.toLowerCase()
  if (/iphone|android|mobile/.test(lower)) return { label: "Mobile", Icon: Smartphone }
  if (/ipad|tablet/.test(lower)) return { label: "Tablet", Icon: Smartphone }
  return { label: "Desktop", Icon: Monitor }
}

function formatRelative(dateString: string): string {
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
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

function formatLabel(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

function ActivityLogContent() {
  const searchParams = useSearchParams()
  const rawTab = searchParams.get("tab")
  const initialTab: "actions" | "logins" | "signups" =
    rawTab === "logins" ? "logins" : rawTab === "signups" ? "signups" : "actions"
  const initialRoleParam = searchParams.get("role")
  const initialRole =
    initialRoleParam === "staff" || initialRoleParam === "admin"
      ? initialRoleParam
      : "all"

  const [tab, setTab] = useState<"actions" | "logins" | "signups">(initialTab)

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">
            Activity Log
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Monitor team actions, sign-in security, and every user sign-up journey.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap items-center rounded-lg border border-gray-200 bg-[#FAF6FB] p-0.5 w-fit shrink-0"
          role="tablist"
          aria-label="Activity views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "actions"}
            onClick={() => setTab("actions")}
            className={cn(
              "inline-flex items-center gap-1.5 h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap",
              tab === "actions"
                ? "bg-[#7B2D8E] text-white"
                : "text-gray-600 hover:text-[#7B2D8E]",
            )}
          >
            <Activity className="h-3 w-3 shrink-0" />
            Staff activity
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "logins"}
            onClick={() => setTab("logins")}
            className={cn(
              "inline-flex items-center gap-1.5 h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap",
              tab === "logins"
                ? "bg-[#7B2D8E] text-white"
                : "text-gray-600 hover:text-[#7B2D8E]",
            )}
          >
            <LogIn className="h-3 w-3 shrink-0" />
            Login activity
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "signups"}
            onClick={() => setTab("signups")}
            className={cn(
              "inline-flex items-center gap-1.5 h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap",
              tab === "signups"
                ? "bg-[#7B2D8E] text-white"
                : "text-gray-600 hover:text-[#7B2D8E]",
            )}
          >
            <UserPlus className="h-3 w-3 shrink-0" />
            Signup activity
          </button>
        </div>
      </div>

      {tab === "actions" ? (
        <ActionsPanel initialRole={initialRole} />
      ) : tab === "logins" ? (
        <LoginsPanel />
      ) : (
        <SignupsPanel />
      )}
    </div>
  )
}

export default function ActivityLogPage() {
  return (
    <Suspense fallback={null}>
      <ActivityLogContent />
    </Suspense>
  )
}

function ActionsPanel({ initialRole = "all" }: { initialRole?: string }) {
  const [activities, setActivities] = useState<ActivityItem[]>([])
  const [staffMembers, setStaffMembers] = useState<StaffMemberOption[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [filterRole, setFilterRole] = useState(initialRole)
  const [filterStaff, setFilterStaff] = useState("all")
  const [filterAction, setFilterAction] = useState("all")
  const [filterEntity, setFilterEntity] = useState("all")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const fetchActivities = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "25",
        ...(filterRole !== "all" && { role: filterRole }),
        ...(filterStaff !== "all" && { staff_id: filterStaff }),
        ...(filterAction !== "all" && { action: filterAction }),
        ...(filterEntity !== "all" && { entity_type: filterEntity }),
        ...(search.trim() ? { q: search.trim() } : {}),
      })
      const res = await fetch(`/api/admin/activity?${params}`, { cache: "no-store" })
      const data = await res.json()
      if (res.ok) {
        setActivities(data.activities || [])
        if (Array.isArray(data.staffMembers)) {
          setStaffMembers(data.staffMembers)
        }
        setTotalPages(data.pagination?.totalPages || data.totalPages || 1)
      }
    } catch (error) {
      console.error("Failed to fetch activities:", error)
    } finally {
      setLoading(false)
    }
  }, [page, filterRole, filterStaff, filterAction, filterEntity, search])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchActivities()
    }, search ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [fetchActivities, search])

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 p-0.5">
          {[
            { id: "all", label: "All team" },
            { id: "staff", label: "Staff" },
            { id: "admin", label: "Admins" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setFilterRole(opt.id)
                setPage(1)
              }}
              className={cn(
                "inline-flex items-center h-7 rounded-md px-2.5 text-[11.5px] font-medium transition-colors cursor-pointer",
                filterRole === opt.id
                  ? "bg-white text-[#7B2D8E] ring-1 ring-gray-200/80"
                  : "text-gray-600 hover:text-gray-900",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void fetchActivities()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          Refresh
        </button>
      </div>

      <Card className="border-border/50">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by staff name, action, or details..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select
                value={filterStaff}
                onValueChange={(v) => {
                  setFilterStaff(v)
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full sm:w-[175px]">
                  <User className="mr-2 h-4 w-4" />
                  <SelectValue placeholder="Team member" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All team members</SelectItem>
                  {staffMembers.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={filterAction}
                onValueChange={(v) => {
                  setFilterAction(v)
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full sm:w-[155px]">
                  <Filter className="mr-2 h-4 w-4" />
                  <SelectValue placeholder="Action" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All actions</SelectItem>
                  <SelectItem value="create">Create</SelectItem>
                  <SelectItem value="update">Update</SelectItem>
                  <SelectItem value="delete">Delete</SelectItem>
                  <SelectItem value="reply">Reply</SelectItem>
                  <SelectItem value="status_change">Status change</SelectItem>
                  <SelectItem value="email">Email sent</SelectItem>
                  <SelectItem value="payment">Payment / Refund</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={filterEntity}
                onValueChange={(v) => {
                  setFilterEntity(v)
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full sm:w-[155px]">
                  <SelectValue placeholder="Entity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="user">Users</SelectItem>
                  <SelectItem value="booking">Bookings</SelectItem>
                  <SelectItem value="transaction">Transactions</SelectItem>
                  <SelectItem value="live_chat">Live chat</SelectItem>
                  <SelectItem value="gift_card">Gift cards</SelectItem>
                  <SelectItem value="complaint">Complaints</SelectItem>
                  <SelectItem value="ticket">Tickets</SelectItem>
                  <SelectItem value="consultation">Consultations</SelectItem>
                  <SelectItem value="survey">Surveys</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/50">
        <CardHeader className="border-b border-border/50">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Activity className="h-5 w-5 text-[#7B2D8E]" />
            Recent activity
          </CardTitle>
          <CardDescription>
            Showing {activities.length}{" "}
            {activities.length === 1 ? "entry" : "entries"}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : activities.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Activity className="h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 text-lg font-medium text-muted-foreground">
                No activity matches these filters
              </p>
              <p className="text-sm text-muted-foreground/70">
                Staff and admin actions appear here automatically as they work.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/50">
              {activities.map((a, idx) => {
                const isTeamActor =
                  (a.actor_role === "staff" || a.actor_role === "admin") &&
                  Boolean(a.staff_id || a.actor_id)
                const profileId = a.staff_id || a.actor_id
                return (
                  <li
                    key={a.id}
                    className="flex items-start gap-4 p-4 transition-colors hover:bg-muted/30"
                  >
                    <div className="relative flex flex-col items-center">
                      <div
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-full border",
                          actionColors[a.action] ||
                            "bg-gray-100 text-gray-600 border-gray-200",
                        )}
                      >
                        {actionIcons[a.action] || <Activity className="h-4 w-4" />}
                      </div>
                      {idx < activities.length - 1 && (
                        <div className="absolute top-10 h-full w-px bg-border/50" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isTeamActor && profileId ? (
                          <Link
                            href={`/admin/staff/${profileId}`}
                            className="font-medium text-foreground hover:text-[#7B2D8E] hover:underline"
                          >
                            {a.actor_name || "Staff"}
                          </Link>
                        ) : (
                          <span className="font-medium text-foreground">
                            {a.actor_name || "System"}
                          </span>
                        )}
                        <Badge variant="outline" className="text-xs capitalize">
                          {a.actor_role || "system"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        <span className="font-medium text-foreground/80">
                          {formatLabel(a.action_raw || a.action)}
                        </span>{" "}
                        <span className="inline-flex items-center gap-1">
                          {entityIcons[a.entity_type]}
                          {formatLabel(a.entity_type)}
                        </span>
                      </p>
                      {a.details && (
                        <p className="mt-2 rounded-md bg-muted/50 p-2 text-sm text-muted-foreground">
                          {a.details}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="text-sm text-muted-foreground">
                        {formatRelative(a.created_at)}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  )
}

function LoginsPanel() {
  const [logins, setLogins] = useState<LoginItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [eventFilter, setEventFilter] = useState("all")
  const [roleFilter, setRoleFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [stats, setStats] = useState({
    signins24h: 0,
    failed24h: 0,
    signups7d: 0,
    unique24h: 0,
  })

  useEffect(() => {
    void fetchLogins()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, eventFilter, roleFilter])

  const fetchLogins = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "30",
        event: eventFilter,
        role: roleFilter,
        ...(search ? { q: search } : {}),
      })
      const res = await fetch(`/api/admin/activity/logins?${params}`)
      const data = await res.json()
      if (res.ok && data.success) {
        setLogins(data.logins || [])
        setTotalPages(data.pagination?.totalPages || 1)
        setStats(data.stats || stats)
      }
    } catch (error) {
      console.error("Failed to fetch logins:", error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Sign-ins · 24h" value={stats.signins24h} icon={LogIn} tone="purple" />
        <StatTile label="Unique · 24h" value={stats.unique24h} icon={User} tone="muted" />
        <StatTile
          label="Failed · 24h"
          value={stats.failed24h}
          icon={ShieldAlert}
          tone={stats.failed24h > 0 ? "rose" : "muted"}
        />
        <StatTile label="New signups · 7d" value={stats.signups7d} icon={UserPlus} tone="emerald" />
      </div>

      <Card className="border-border/50">
        <CardContent className="p-4">
          <div className="flex flex-col gap-4 sm:flex-row">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setPage(1)
                void fetchLogins()
              }}
              className="relative flex-1"
            >
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, email or identifier..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </form>
            <div className="flex flex-wrap gap-2">
              <Select
                value={roleFilter}
                onValueChange={(v) => {
                  setRoleFilter(v)
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full sm:w-[140px]">
                  <SelectValue placeholder="Role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="user">Customers</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={eventFilter}
                onValueChange={(v) => {
                  setEventFilter(v)
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full sm:w-[180px]">
                  <Filter className="mr-2 h-4 w-4" />
                  <SelectValue placeholder="Event" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All events</SelectItem>
                  <SelectItem value="signin">Successful sign-in</SelectItem>
                  <SelectItem value="signin_failed">Failed attempt</SelectItem>
                  <SelectItem value="signup">Sign-up</SelectItem>
                  <SelectItem value="logout">Logout</SelectItem>
                  <SelectItem value="password_change">Password change</SelectItem>
                  <SelectItem value="password_reset_requested">Reset requested</SelectItem>
                  <SelectItem value="role_change">Role change</SelectItem>
                  <SelectItem value="2fa_enabled">2FA enabled</SelectItem>
                  <SelectItem value="2fa_disabled">2FA disabled</SelectItem>
                </SelectContent>
              </Select>
              <button
                type="button"
                onClick={() => {
                  setPage(1)
                  void fetchLogins()
                }}
                disabled={loading}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
                Refresh
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/50">
        <CardHeader className="border-b border-border/50">
          <CardTitle className="flex items-center gap-2 text-lg">
            <LogIn className="h-5 w-5 text-[#7B2D8E]" />
            Login &amp; auth events
          </CardTitle>
          <CardDescription>
            Verified sign-in and security history. Showing {logins.length}{" "}
            {logins.length === 1 ? "event" : "events"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : logins.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <LogIn className="h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 text-lg font-medium text-muted-foreground">
                No login events
              </p>
              <p className="text-sm text-muted-foreground/70">
                Events will appear here as users sign in or out.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/50">
              {logins.map((l) => {
                const tone =
                  loginEventColors[l.eventType] ||
                  "bg-gray-100 text-gray-600 border-gray-200"
                const icon =
                  loginEventIcons[l.eventType] || <Activity className="h-4 w-4" />
                const device = deviceFromUA(l.userAgent)
                const newDevice = (l.eventData as any)?.newDevice
                return (
                  <li key={l.id}>
                    <Link
                      href={`/admin/activity/${l.id}`}
                      className="flex items-start gap-4 p-4 transition-colors hover:bg-muted/30"
                    >
                      <div
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-full border flex-shrink-0",
                          tone,
                        )}
                      >
                        {icon}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground truncate">
                            {l.userName}
                          </span>
                          {l.userRole && (
                            <Badge variant="outline" className="text-xs capitalize">
                              {l.userRole}
                            </Badge>
                          )}
                          <Badge
                            className={cn(
                              "text-xs border",
                              loginEventColors[l.eventType] ||
                                "bg-gray-100 text-gray-600 border-gray-200",
                            )}
                          >
                            {formatLabel(l.eventType)}
                          </Badge>
                          {newDevice && (
                            <Badge className="text-xs border bg-[#5A1D6A]/10 text-[#5A1D6A] border-[#5A1D6A]/25">
                              New device
                            </Badge>
                          )}
                        </div>
                        {l.userEmail && (
                          <p className="mt-0.5 text-xs text-muted-foreground truncate">
                            {l.userEmail}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <device.Icon className="h-3 w-3" />
                            {device.label}
                          </span>
                          {l.ipAddress && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Globe className="h-3 w-3" />
                              {l.ipAddress}
                            </span>
                          )}
                        </div>
                        {l.userAgent && (
                          <p className="mt-1 truncate text-[11px] text-muted-foreground/80">
                            {l.userAgent}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-right flex items-center gap-1.5">
                        <span className="text-sm text-muted-foreground whitespace-nowrap">
                          {formatRelative(l.createdAt)}
                        </span>
                        <ChevronRightIcon className="h-4 w-4 text-muted-foreground/40" />
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  )
}

function formatDurationShort(sec: number): string {
  if (sec < 60) return `${sec}s`
  const mins = Math.floor(sec / 60)
  const rem = sec % 60
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`
}

const signupStatusMeta: Record<
  SignupJourneySummary["status"],
  { label: string; badgeClass: string; iconClass: string; Icon: typeof CheckCircle2 }
> = {
  completed: {
    label: "Completed",
    badgeClass: "bg-[#7B2D8E] text-white border-[#7B2D8E]",
    iconClass: "bg-[#7B2D8E] text-white border-[#7B2D8E]",
    Icon: CheckCircle2,
  },
  error: {
    label: "Blocked by error",
    badgeClass: "bg-white text-[#5A1D6A] border-[#5A1D6A]/35",
    iconClass: "bg-[#FAF6FB] text-[#5A1D6A] border-[#5A1D6A]/35",
    Icon: AlertTriangle,
  },
  stopped: {
    label: "Stopped",
    badgeClass: "bg-gray-50 text-gray-700 border-gray-200",
    iconClass: "bg-gray-50 text-gray-600 border-gray-200",
    Icon: Clock,
  },
  in_progress: {
    label: "In progress",
    badgeClass: "bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/25",
    iconClass: "bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/25",
    Icon: UserPlus,
  },
}

function SignupsPanel() {
  const [journeys, setJourneys] = useState<SignupJourneySummary[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [stepFilter, setStepFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [stats, setStats] = useState<SignupJourneyStats>({
    total: 0,
    completed: 0,
    stopped: 0,
    withErrors: 0,
    inProgress: 0,
  })

  const fetchSignups = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "25",
        status: statusFilter,
        step: stepFilter,
        ...(search.trim() ? { q: search.trim() } : {}),
      })
      const res = await fetch(`/api/admin/activity/signups?${params}`, {
        credentials: "include",
        cache: "no-store",
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setJourneys(data.journeys || [])
        setTotalPages(data.pagination?.totalPages || 1)
        if (data.stats) setStats(data.stats)
      }
    } catch (error) {
      console.error("Failed to fetch signup activity:", error)
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter, stepFilter, search])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchSignups()
    }, search ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [fetchSignups, search])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Attempts · 30d" value={stats.total} icon={UserPlus} tone="purple" />
        <StatTile label="Completed" value={stats.completed} icon={CheckCircle2} tone="emerald" />
        <StatTile label="Stopped early" value={stats.stopped} icon={Clock} tone="muted" />
        <StatTile
          label="Hit errors"
          value={stats.withErrors}
          icon={AlertTriangle}
          tone={stats.withErrors > 0 ? "rose" : "muted"}
        />
      </div>

      <Card className="border-border/50">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, email, IP, or error message..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v)
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full sm:w-[165px]">
                  <Filter className="mr-2 h-4 w-4" />
                  <SelectValue placeholder="Outcome" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All outcomes</SelectItem>
                  <SelectItem value="error">Blocked by error</SelectItem>
                  <SelectItem value="stopped">Stopped early</SelectItem>
                  <SelectItem value="has_errors">Any errors hit</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="in_progress">In progress</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={stepFilter}
                onValueChange={(v) => {
                  setStepFilter(v)
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full sm:w-[195px]">
                  <SelectValue placeholder="Where they stopped" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All steps</SelectItem>
                  <SelectItem value="details">Step 1 · Account details</SelectItem>
                  <SelectItem value="gender">Step 2 · Personalization</SelectItem>
                  <SelectItem value="terms">Step 3 · Terms &amp; captcha</SelectItem>
                  <SelectItem value="verify_email">Step 4 · Email verification</SelectItem>
                  <SelectItem value="social">Social sign-up</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
              <button
                type="button"
                onClick={() => void fetchSignups()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
                Refresh
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/50">
        <CardHeader className="border-b border-border/50">
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserPlus className="h-5 w-5 text-[#7B2D8E]" />
            User sign-up journeys
          </CardTitle>
          <CardDescription>
            Every step users reached during sign-up, where they stopped, and any errors encountered. Showing{" "}
            {journeys.length} {journeys.length === 1 ? "attempt" : "attempts"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : journeys.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center px-4">
              <UserPlus className="h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 text-lg font-medium text-muted-foreground">
                No sign-up activity yet
              </p>
              <p className="text-sm text-muted-foreground/70">
                Sign-up steps, errors, and drop-offs will appear here automatically as visitors register.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/50">
              {journeys.map((j) => {
                const meta = signupStatusMeta[j.status]
                const StatusIcon = meta.Icon
                const device = deviceFromUA(j.userAgent)
                const isExpanded = expandedId === j.attemptId

                return (
                  <li key={j.attemptId} data-testid="signup-journey-item">
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setExpandedId((prev) => (prev === j.attemptId ? null : j.attemptId))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          setExpandedId((prev) => (prev === j.attemptId ? null : j.attemptId))
                        }
                      }}
                      className={cn(
                        "flex items-start gap-4 p-4 transition-colors cursor-pointer",
                        isExpanded ? "bg-[#FAF6FB]/70" : "hover:bg-muted/30",
                      )}
                    >
                      <div
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-full border flex-shrink-0",
                          meta.iconClass,
                        )}
                      >
                        <StatusIcon className="h-4 w-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground truncate">
                            {j.displayName}
                          </span>
                          <Badge className={cn("text-xs border", meta.badgeClass)}>
                            {meta.label}
                          </Badge>
                          <Badge variant="outline" className="text-xs text-gray-700 bg-white">
                            {j.stoppedAtLabel}
                          </Badge>
                          {j.errorCount > 0 && (
                            <Badge className="text-xs border bg-[#5A1D6A]/10 text-[#5A1D6A] border-[#5A1D6A]/25">
                              {j.errorCount} {j.errorCount === 1 ? "error" : "errors"}
                            </Badge>
                          )}
                        </div>

                        {j.email && j.email !== j.displayName && (
                          <p className="mt-0.5 text-xs text-muted-foreground truncate">
                            {j.email}
                          </p>
                        )}

                        {j.latestError && (
                          <p className="mt-2 rounded-lg border border-[#5A1D6A]/20 bg-[#FAF6FB] px-3 py-1.5 text-xs text-[#5A1D6A]">
                            <span className="font-semibold">Latest error:</span>{" "}
                            {j.latestError.message}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <device.Icon className="h-3 w-3" />
                            {device.label}
                          </span>
                          {j.ipAddress && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Globe className="h-3 w-3" />
                              {j.ipAddress}
                            </span>
                          )}
                          <span>
                            {j.events.length} {j.events.length === 1 ? "event" : "events"}
                          </span>
                          {j.durationSec > 0 && (
                            <span>Duration {formatDurationShort(j.durationSec)}</span>
                          )}
                          {j.userId && (
                            <Link
                              href={`/admin/users/${j.userId}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-0.5 font-medium text-[#7B2D8E] hover:underline"
                            >
                              View user
                              <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right flex items-center gap-1.5">
                        <span className="text-xs sm:text-sm text-muted-foreground whitespace-nowrap">
                          {formatRelative(j.lastActivityAt)}
                        </span>
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 text-muted-foreground/60 transition-transform",
                            isExpanded && "rotate-180 text-[#7B2D8E]",
                          )}
                        />
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-gray-100 bg-[#FAF6FB]/40 px-4 py-3.5 sm:px-6">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500 mb-3">
                          Step-by-step timeline ({j.events.length})
                        </p>
                        <ol className="space-y-2.5 border-l border-[#7B2D8E]/25 pl-4">
                          {j.events.map((ev) => (
                            <li key={ev.id} className="relative">
                              <span
                                className={cn(
                                  "absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border",
                                  ev.isError
                                    ? "bg-white border-[#5A1D6A]"
                                    : ev.eventType === "signup_completed"
                                      ? "bg-[#7B2D8E] border-[#7B2D8E]"
                                      : "bg-[#FAF6FB] border-[#7B2D8E]/60",
                                )}
                              />
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={cn(
                                      "text-xs font-semibold",
                                      ev.isError ? "text-[#5A1D6A]" : "text-gray-900",
                                    )}
                                  >
                                    {ev.label}
                                  </span>
                                  <span className="text-[11px] text-gray-500">
                                    · {ev.stepLabel}
                                  </span>
                                  {ev.errorCode && (
                                    <span className="rounded border border-[#5A1D6A]/20 bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#5A1D6A]">
                                      {ev.errorCode}
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-[11px] text-gray-400 tabular-nums">
                                  {new Date(ev.createdAt).toLocaleTimeString("en-US", {
                                    hour: "numeric",
                                    minute: "2-digit",
                                    second: "2-digit",
                                  })}
                                </span>
                              </div>
                              {ev.errorMessage && (
                                <p className="mt-1 text-xs text-[#5A1D6A] bg-white border border-[#5A1D6A]/15 rounded-md px-2.5 py-1.5">
                                  {ev.errorMessage}
                                </p>
                              )}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  )
}

function StatTile({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string
  value: number
  icon: React.ComponentType<{ className?: string }>
  tone: "purple" | "rose" | "emerald" | "muted"
}) {
  const palette = {
    purple: "bg-[#7B2D8E] text-white",
    rose: "bg-[#5A1D6A]/12 text-[#5A1D6A]",
    emerald: "bg-[#7B2D8E]/10 text-[#7B2D8E]",
    muted: "bg-gray-100 text-gray-500",
  }[tone]
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", palette)}>
          <Icon className="h-4 w-4" />
        </span>
        <p className="text-2xl font-bold tabular-nums text-gray-900">{value}</p>
      </div>
      <p className="mt-2 text-xs font-medium text-muted-foreground">{label}</p>
    </div>
  )
}
