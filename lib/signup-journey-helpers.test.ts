import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  sanitizeSignupEventInput,
  sanitizeSignupMetadata,
  buildSignupJourneys,
  computeSignupJourneyStats,
  filterSignupJourneys,
  type RawSignupJourneyRow,
} from './signup-journey-helpers'

describe('sanitizeSignupMetadata', () => {
  it('strips sensitive fields like passwords, otp codes, and captcha tokens', () => {
    const clean = sanitizeSignupMetadata({
      field: 'password',
      password: 'SuperSecretPassword123!',
      otp: '123456',
      captchaToken: 'tok_abc',
      provider: 'Google',
      httpStatus: 400,
    })

    assert.deepEqual(clean, {
      field: 'password',
      provider: 'Google',
      httpStatus: 400,
    })
  })
})

describe('sanitizeSignupEventInput', () => {
  it('rejects client attempts to forge server-only completion events', () => {
    const forged = sanitizeSignupEventInput(
      {
        attemptId: 'attempt_12345678',
        step: 'completed',
        eventType: 'signup_completed',
        userId: 'user-1',
      },
      { clientOnly: true },
    )
    assert.equal(forged, null)
  })

  it('accepts valid client events, lowercases email, and strips userId', () => {
    const valid = sanitizeSignupEventInput(
      {
        attemptId: 'attempt_12345678',
        userId: 'should-be-stripped',
        email: '  Ada.Lovelace@Example.COM ',
        fullName: 'Ada Lovelace',
        step: 'details',
        eventType: 'validation_error',
        errorCode: 'password_mismatch',
        errorMessage: 'Passwords do not match',
        metadata: { field: 'confirmPassword', password: 'secret' },
      },
      { clientOnly: true },
    )

    assert.ok(valid)
    assert.equal(valid.userId, null)
    assert.equal(valid.email, 'ada.lovelace@example.com')
    assert.equal(valid.errorCode, 'password_mismatch')
    assert.deepEqual(valid.metadata, { field: 'confirmPassword' })
  })

  it('rejects malformed attempt IDs', () => {
    assert.equal(
      sanitizeSignupEventInput({
        attemptId: 'bad id!',
        step: 'details',
        eventType: 'page_opened',
      }),
      null,
    )
  })
})

describe('buildSignupJourneys', () => {
  const baseNow = new Date('2026-12-11T14:00:00.000Z').getTime()

  const sampleRows: RawSignupJourneyRow[] = [
    // Attempt 1: Completed after hitting one OTP error
    {
      id: 1,
      attempt_id: 'attempt_completed_01',
      step: 'details',
      event_type: 'page_opened',
      ip_address: '102.89.1.10',
      user_agent: 'Mozilla/5.0 (iPhone)',
      created_at: '2026-12-11T13:50:00.000Z',
    },
    {
      id: 2,
      attempt_id: 'attempt_completed_01',
      email: 'ada@example.com',
      full_name: 'Ada Obi',
      step: 'terms',
      event_type: 'account_created',
      user_id: 'u-100',
      created_at: '2026-12-11T13:51:00.000Z',
    },
    {
      id: 3,
      attempt_id: 'attempt_completed_01',
      email: 'ada@example.com',
      step: 'verify_email',
      event_type: 'otp_error',
      error_code: 'invalid',
      error_message: 'That code is incorrect. Please check and try again.',
      created_at: '2026-12-11T13:52:00.000Z',
    },
    {
      id: 4,
      attempt_id: 'attempt_completed_01',
      email: 'ada@example.com',
      user_id: 'u-100',
      step: 'completed',
      event_type: 'signup_completed',
      created_at: '2026-12-11T13:52:30.000Z',
    },
    // Attempt 2: Blocked on duplicate email error then left page
    {
      id: 5,
      attempt_id: 'attempt_error_02',
      email: 'tunde@example.com',
      full_name: 'Tunde Bello',
      step: 'details',
      event_type: 'page_opened',
      ip_address: '102.89.2.22',
      created_at: '2026-12-11T13:55:00.000Z',
    },
    {
      id: 6,
      attempt_id: 'attempt_error_02',
      email: 'tunde@example.com',
      full_name: 'Tunde Bello',
      step: 'terms',
      event_type: 'submit_error',
      error_code: 'account_create_failed',
      error_message: 'An account with this email already exists',
      created_at: '2026-12-11T13:56:00.000Z',
    },
    {
      id: 7,
      attempt_id: 'attempt_error_02',
      email: 'tunde@example.com',
      step: 'terms',
      event_type: 'abandoned',
      created_at: '2026-12-11T13:56:20.000Z',
    },
    // Attempt 3: Stopped quietly on step 2 (gender) over 20 mins ago
    {
      id: 8,
      attempt_id: 'attempt_stopped_03',
      email: 'zainab@example.com',
      full_name: 'Zainab Musa',
      step: 'details',
      event_type: 'page_opened',
      created_at: '2026-12-11T13:20:00.000Z',
    },
    {
      id: 9,
      attempt_id: 'attempt_stopped_03',
      email: 'zainab@example.com',
      full_name: 'Zainab Musa',
      step: 'gender',
      event_type: 'step_completed',
      metadata: { fromStep: 'details', toStep: 'gender' },
      created_at: '2026-12-11T13:22:00.000Z',
    },
  ]

  it('groups events by attempt, derives accurate status, drop-off step, and errors', () => {
    const journeys = buildSignupJourneys(sampleRows, baseNow)
    assert.equal(journeys.length, 3)

    // Ordered by lastActivityAt DESC -> attempt_error_02, attempt_completed_01, attempt_stopped_03
    assert.equal(journeys[0].attemptId, 'attempt_error_02')
    assert.equal(journeys[0].status, 'error')
    assert.equal(journeys[0].stoppedAtLabel, 'Stopped at Step 3 · Terms & captcha')
    assert.equal(journeys[0].errorCount, 1)
    assert.equal(
      journeys[0].latestError?.message,
      'An account with this email already exists',
    )

    assert.equal(journeys[1].attemptId, 'attempt_completed_01')
    assert.equal(journeys[1].status, 'completed')
    assert.equal(journeys[1].stoppedAtLabel, 'Completed sign-up')
    assert.equal(journeys[1].errorCount, 1)
    assert.equal(journeys[1].userId, 'u-100')
    assert.equal(journeys[1].durationSec, 150)

    assert.equal(journeys[2].attemptId, 'attempt_stopped_03')
    assert.equal(journeys[2].status, 'stopped')
    assert.equal(journeys[2].stoppedAtLabel, 'Stopped at Step 2 · Personalization')
    assert.equal(journeys[2].errorCount, 0)
  })

  it('computes accurate summary statistics and filters', () => {
    const journeys = buildSignupJourneys(sampleRows, baseNow)
    const stats = computeSignupJourneyStats(journeys)

    assert.deepEqual(stats, {
      total: 3,
      completed: 1,
      stopped: 1,
      withErrors: 2,
      inProgress: 0,
    })

    assert.equal(filterSignupJourneys(journeys, { status: 'error' }).length, 1)
    assert.equal(filterSignupJourneys(journeys, { status: 'has_errors' }).length, 2)
    assert.equal(filterSignupJourneys(journeys, { step: 'gender' }).length, 1)
    assert.equal(filterSignupJourneys(journeys, { q: 'already exists' }).length, 1)
  })
})
