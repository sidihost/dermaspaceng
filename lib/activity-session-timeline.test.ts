import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildUserSessionTimeline,
  formatDurationMins,
  reconstructUserSessions,
  sliceSessionTimeline,
} from './activity-session-timeline'

test('reconstructUserSessions computes exact signin->logout duration and inferred activity duration', () => {
  const nowMs = Date.parse('2026-11-28T16:00:00.000Z')
  const sessions = reconstructUserSessions({
    nowMs,
    authEvents: [
      { id: 1, eventType: 'signin', createdAt: '2026-11-26T10:00:00.000Z' },
      { id: 2, eventType: 'logout', createdAt: '2026-11-26T10:45:00.000Z' },
      { id: 3, eventType: 'signin', createdAt: '2026-11-27T14:00:00.000Z' },
    ],
    pageViews: [
      { createdAt: '2026-11-27T14:05:00.000Z' },
      { createdAt: '2026-11-27T14:19:00.000Z' },
      // Standalone cookie-authenticated session on Nov 28
      { createdAt: '2026-11-28T09:00:00.000Z' },
      { createdAt: '2026-11-28T09:11:00.000Z' },
    ],
    behaviors: [{ createdAt: '2026-11-28T09:14:00.000Z', dwellMs: 60_000 }],
  })

  assert.equal(sessions.length, 3)
  assert.equal(sessions[0].durationMins, 45)
  assert.equal(sessions[0].explicitLogout, true)

  // Nov 27 signin + page view at +19m + 1m trailing dwell = 20m
  assert.equal(sessions[1].durationMins, 20)
  assert.equal(sessions[1].explicitLogout, false)

  // Nov 28 standalone activity cluster: 09:00 -> 09:14 + 1m dwell = 15m
  assert.equal(sessions[2].durationMins, 15)
  assert.equal(sessions[2].source, 'activity')
})

test('buildUserSessionTimeline returns continuous 30-day series with daily frequency, duration, and failed counts', () => {
  const nowMs = Date.parse('2026-11-28T16:00:00.000Z')
  const timeline = buildUserSessionTimeline({
    userId: 'user-123',
    windowDays: 30,
    nowMs,
    authEvents: [
      { id: 10, eventType: 'signin', createdAt: '2026-11-28T08:00:00.000Z' },
      { id: 11, eventType: 'logout', createdAt: '2026-11-28T08:30:00.000Z' },
      { id: 12, eventType: 'signin', createdAt: '2026-11-28T12:00:00.000Z' },
      { id: 13, eventType: 'logout', createdAt: '2026-11-28T13:00:00.000Z' },
      { id: 14, eventType: 'signin_failed', createdAt: '2026-11-28T11:55:00.000Z' },
    ],
  })

  assert.equal(timeline.points.length, 30)
  const today = timeline.points[timeline.points.length - 1]
  assert.equal(today.date, '2026-11-28')
  assert.equal(today.sessions, 2)
  assert.equal(today.totalDurationMins, 90)
  assert.equal(today.avgDurationMins, 45)
  assert.equal(today.failedAttempts, 1)

  assert.equal(timeline.summary.totalSessions, 2)
  assert.equal(timeline.summary.totalDurationMins, 90)
  assert.equal(timeline.summary.avgDurationMins, 45)
  assert.equal(timeline.summary.activeDays, 1)
  assert.equal(timeline.summary.peakDay?.date, '2026-11-28')
})

test('sliceSessionTimeline recomputes 14-day window metrics cleanly and formatDurationMins formats hours/mins', () => {
  const nowMs = Date.parse('2026-11-28T16:00:00.000Z')
  const timeline = buildUserSessionTimeline({
    userId: 'user-456',
    windowDays: 30,
    nowMs,
    authEvents: [
      // Outside last 14 days (Nov 5)
      { id: 1, eventType: 'signin', createdAt: '2026-11-05T10:00:00.000Z' },
      { id: 2, eventType: 'logout', createdAt: '2026-11-05T11:00:00.000Z' },
      // Inside last 14 days (Nov 25)
      { id: 3, eventType: 'signin', createdAt: '2026-11-25T10:00:00.000Z' },
      { id: 4, eventType: 'logout', createdAt: '2026-11-25T10:24:00.000Z' },
    ],
  })

  const last14 = sliceSessionTimeline(timeline.points, 14)
  assert.equal(last14.points.length, 14)
  assert.equal(last14.summary.totalSessions, 1)
  assert.equal(last14.summary.totalDurationMins, 24)
  assert.equal(formatDurationMins(0), '0m')
  assert.equal(formatDurationMins(24), '24m')
  assert.equal(formatDurationMins(60), '1h')
  assert.equal(formatDurationMins(95), '1h 35m')
})
