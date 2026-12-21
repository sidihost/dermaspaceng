'use client'

/**
 * Recharts dual-metric timeline chart for the Admin Activity Detail page.
 *
 * Visualizes recent session frequency (bars, left axis) alongside session
 * duration in minutes (smooth line, right axis) for the inspected user ID.
 * Flat white surface, hairline borders, Dermaspace #7B2D8E palette, no gradients
 * or drop shadows.
 */

import { useMemo, useState } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, BarChart3, CalendarDays, Clock } from 'lucide-react'
import {
  formatDurationMins,
  sliceSessionTimeline,
  type SessionTimelinePoint,
} from '@/lib/activity-session-timeline'
import { cn } from '@/lib/utils'

type WindowDays = 14 | 30
type DurationMode = 'avg' | 'total'

export interface SessionTimelineChartProps {
  userId: string | null
  points: SessionTimelinePoint[]
}

export function SessionTimelineChart({
  userId,
  points,
}: SessionTimelineChartProps) {
  const [windowDays, setWindowDays] = useState<WindowDays>(14)
  const [durationMode, setDurationMode] = useState<DurationMode>('avg')

  const { points: visiblePoints, summary } = useMemo(
    () => sliceSessionTimeline(points, windowDays),
    [points, windowDays],
  )

  const chartData = useMemo(
    () =>
      visiblePoints.map((p) => ({
        ...p,
        durationValue:
          durationMode === 'avg' ? Math.round(p.avgDurationMins) : p.totalDurationMins,
      })),
    [visiblePoints, durationMode],
  )

  if (!userId) {
    return (
      <section
        data-testid="session-timeline-chart"
        className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E]">
            <BarChart3 className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">
              Session frequency &amp; duration
            </h2>
            <p className="text-xs text-gray-500">
              No user ID is linked to this anonymous event, so session history is unavailable.
            </p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section
      data-testid="session-timeline-chart"
      className="overflow-hidden rounded-2xl border border-gray-200 bg-white"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E]">
            <BarChart3 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-gray-900 leading-snug">
              Session frequency &amp; duration
            </h2>
            <p className="text-[11px] text-gray-500 truncate">
              Last {windowDays} days for user{' '}
              <span className="font-mono text-gray-600">{userId.slice(0, 8)}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          {/* Duration mode switch */}
          <div
            role="tablist"
            aria-label="Duration metric"
            className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-50 p-0.5"
          >
            {(
              [
                { key: 'avg', label: 'Avg dur.' },
                { key: 'total', label: 'Total dur.' },
              ] as const
            ).map((opt) => {
              const active = durationMode === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDurationMode(opt.key)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                    active
                      ? 'bg-white text-[#7B2D8E]'
                      : 'text-gray-500 hover:text-gray-800',
                  )}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          {/* Window range switch */}
          <div
            role="tablist"
            aria-label="Timeline window"
            className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-50 p-0.5"
          >
            {([14, 30] as const).map((days) => {
              const active = windowDays === days
              return (
                <button
                  key={days}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setWindowDays(days)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                    active
                      ? 'bg-[#7B2D8E] text-white'
                      : 'text-gray-500 hover:text-gray-800',
                  )}
                >
                  {days}d
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* KPI summary strip — 2-col + full-width 3rd row on mobile so labels never truncate; 3 equal columns from sm up */}
      <div className="grid grid-cols-2 sm:grid-cols-3 border-b border-gray-100">
        <KpiCell
          icon={<Activity className="h-3.5 w-3.5" />}
          label="Sessions"
          value={summary.totalSessions.toLocaleString()}
          sub={`${summary.activeDays} active day${summary.activeDays === 1 ? '' : 's'}`}
          className="border-r border-b border-gray-100 sm:border-b-0"
        />
        <KpiCell
          icon={<Clock className="h-3.5 w-3.5" />}
          label="Avg duration"
          value={formatDurationMins(summary.avgDurationMins)}
          sub={`${formatDurationMins(summary.totalDurationMins)} total`}
          className="border-b border-gray-100 sm:border-b-0 sm:border-r"
        />
        <KpiCell
          icon={<CalendarDays className="h-3.5 w-3.5" />}
          label="Busiest day"
          value={summary.peakDay ? summary.peakDay.label : '—'}
          sub={
            summary.peakDay
              ? `${summary.peakDay.sessions} session${summary.peakDay.sessions === 1 ? '' : 's'}`
              : 'No sessions'
          }
          className="col-span-2 sm:col-span-1"
        />
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 pb-1 sm:px-6 sm:pt-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-gray-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#7B2D8E] flex-shrink-0" aria-hidden="true" />
            Session frequency (count)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[#1F1226] flex-shrink-0" aria-hidden="true" />
            {durationMode === 'avg' ? 'Avg session duration (min)' : 'Total duration (min)'}
          </span>
        </div>
        {summary.totalSessions === 0 && (
          <span className="text-[11px] text-gray-400">
            No sessions recorded in the last {windowDays} days
          </span>
        )}
      </div>

      {/* Recharts ComposedChart */}
      <div className="px-2 pt-2 pb-4 sm:px-4">
        <div className="h-[215px] sm:h-[235px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 6, bottom: 4, left: -14 }}
            >
              <CartesianGrid vertical={false} stroke="#F3F4F6" strokeDasharray="0" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#6B7280', fontSize: 11 }}
                minTickGap={18}
              />
              <YAxis
                yAxisId="sessions"
                allowDecimals={false}
                domain={[0, (max: number) => Math.max(2, Math.ceil(max))]}
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#7B2D8E', fontSize: 11 }}
                width={38}
              />
              <YAxis
                yAxisId="duration"
                orientation="right"
                allowDecimals={false}
                domain={[0, (max: number) => Math.max(10, Math.ceil(max * 1.15))]}
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#4B5563', fontSize: 11 }}
                width={44}
                tickFormatter={(v: number) => formatDurationMins(v)}
              />
              <Tooltip
                cursor={{ fill: '#7B2D8E', fillOpacity: 0.06 }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null
                  const pt = payload[0].payload as SessionTimelinePoint & {
                    durationValue: number
                  }
                  return (
                    <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-xs">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-gray-500">
                        {pt.fullDate}
                      </p>
                      <div className="mt-1.5 space-y-1 tabular-nums">
                        <div className="flex items-center justify-between gap-4">
                          <span className="inline-flex items-center gap-1.5 text-gray-600">
                            <span className="h-2 w-2 rounded-sm bg-[#7B2D8E]" />
                            Sessions
                          </span>
                          <span className="font-semibold text-gray-900">
                            {pt.sessions}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="inline-flex items-center gap-1.5 text-gray-600">
                            <span className="h-0.5 w-2.5 bg-[#1F1226]" />
                            Avg duration
                          </span>
                          <span className="font-semibold text-gray-900">
                            {formatDurationMins(pt.avgDurationMins)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-gray-500 pl-4">Total time</span>
                          <span className="font-medium text-gray-700">
                            {formatDurationMins(pt.totalDurationMins)}
                          </span>
                        </div>
                        {pt.failedAttempts > 0 && (
                          <div className="mt-1 border-t border-gray-100 pt-1 flex items-center justify-between gap-4 text-[#5A1D6A]">
                            <span>Failed attempts</span>
                            <span className="font-semibold">{pt.failedAttempts}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                }}
              />
              <Bar
                yAxisId="sessions"
                dataKey="sessions"
                name="Sessions"
                fill="#7B2D8E"
                radius={[5, 5, 0, 0]}
                maxBarSize={windowDays === 30 ? 14 : 22}
              />
              <Line
                yAxisId="duration"
                type="monotone"
                dataKey="durationValue"
                name={durationMode === 'avg' ? 'Avg duration' : 'Total duration'}
                stroke="#1F1226"
                strokeWidth={2}
                dot={{ r: 3, fill: '#FFFFFF', stroke: '#7B2D8E', strokeWidth: 2 }}
                activeDot={{ r: 5, fill: '#7B2D8E', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  )
}

function KpiCell({
  icon,
  label,
  value,
  sub,
  className,
}: {
  icon: React.ReactNode
  label: string
  value: string
  sub: string
  className?: string
}) {
  return (
    <div className={cn('min-w-0 px-3.5 py-3 sm:px-5', className)}>
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400 leading-tight">
        <span className="text-[#7B2D8E] flex-shrink-0">{icon}</span>
        <span>{label}</span>
      </div>
      <p className="mt-1 text-base font-semibold text-gray-900 tabular-nums">
        {value}
      </p>
      <p className="text-[11px] text-gray-500 leading-snug">{sub}</p>
    </div>
  )
}
