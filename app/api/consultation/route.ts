import { createConsultation, ConsultationSlotError, validateConsultationSlot } from '@/lib/consultation-booking'
import { notifyAdminAlert } from '@/lib/admin-alerts'
import { NextResponse } from 'next/server'
import { sendConsultationConfirmation } from '@/lib/email'
import { verifyHCaptcha, getCurrentUser } from '@/lib/auth'
import { v4 as uuidv4 } from 'uuid'
// Per-event QStash reminder: enqueues a one-off message that fires
// 1 hour before the consultation slot. Wrapped fail-soft inside the
// helper, so a QStash outage never breaks consultation creation.
import { scheduleConsultationReminder } from '@/lib/reminders'
import { notifyUser } from '@/lib/notifications'
import { getDeviceInfo } from '@/lib/device-info'
import { generateConsultationAnalysis } from '@/lib/consultation-ai'
import {
  buildConsultationPersistencePlan,
  buildConsultationEmailAction,
  consultationDateError,
  evaluateConsultationCaptchaGate,
} from '@/lib/consultation-mode'
import { resolveEmailOrigin } from '@/lib/email-url'
import { requireSameOrigin, withRateLimit } from '@/lib/api-guard'

const locationNames: Record<string, string> = {
  vi: 'Victoria Island - 237b Muri Okunola St',
  ikoyi: 'Ikoyi - 9 Agbeke Rotinwa Cl, Dolphin Estate'
}

export async function POST(request: Request) {
  try {
    const csrf = requireSameOrigin(request)
    if (csrf) return csrf

    const rl = await withRateLimit(request, {
      bucket: 'consultation:ip',
      limit: 8,
      windowSec: 600,
    })
    if (rl) return rl

    const body = await request.json()
    const { 
      firstName, 
      lastName, 
      email, 
      phone, 
      location, 
      date, 
      time, 
      concerns, 
      notes,
      captchaToken 
    } = body

    // Validate required fields
    if (!firstName || !lastName || !email || !phone || !location || !date || !time) {
      return NextResponse.json(
        { error: 'All required fields must be filled' },
        { status: 400 }
      )
    }

    // Checked here too, so a request cannot get around the calendar in the
    // browser.
    const appointmentDate = String(date).slice(0, 10)
    const dateError = consultationDateError(appointmentDate)
    if (dateError) {
      return NextResponse.json({ error: dateError }, { status: 400 })
    }

    validateConsultationSlot(location, appointmentDate, time)

    // Resolve signed-in session first so registered customers aren't treated
    // as anonymous visitors or forced through anonymous captcha checks.
    const currentUser = await getCurrentUser().catch(() => null)
    const userId = currentUser?.id ?? null

    // Enforce hCaptcha for anonymous submissions — never bypass when token is empty.
    const captchaGate = evaluateConsultationCaptchaGate({
      isSignedIn: Boolean(currentUser),
      hasSecretKey: Boolean(process.env.HCAPTCHA_SECRET_KEY),
      hasSiteKey: Boolean(process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY),
      captchaToken,
    })
    if (captchaGate.action === 'reject') {
      return NextResponse.json({ error: captchaGate.error }, { status: 400 })
    }
    if (captchaGate.action === 'verify') {
      const captchaValid = await verifyHCaptcha(captchaGate.token)
      if (!captchaValid) {
        return NextResponse.json(
          { error: 'Captcha verification failed. Please complete the security check again.' },
          { status: 400 },
        )
      }
    }

    // Capture device / submission metadata so admins can tell whether a
    // request came from a signed-in customer or an anonymous visitor, and
    // from which browser / OS / device / location. Best-effort — never
    // blocks the submission.
    const device = await getDeviceInfo(request).catch(() => null)
    const id = uuidv4()

    // Signed-in users store consultations directly under their account
    // (`is_anonymous = false`, `track_token = null`). Only anonymous
    // visitors receive a private tracking token.
    const { isAnonymous, trackToken } = buildConsultationPersistencePlan({
      userId,
      generateToken: () => (uuidv4() + uuidv4()).replace(/-/g, ''),
    })

    // Generate the AI skin analysis immediately so it's ready right away
    // (in the dashboard for registered users, or on the tracking page for
    // anonymous visitors). Never throws — falls back safely if needed.
    const aiAnalysis = await generateConsultationAnalysis({
      firstName,
      concerns: Array.isArray(concerns) ? concerns : [],
      notes,
    }).catch((err) => {
      console.error('consultation analysis threw unexpectedly', err)
      return null
    })

    await createConsultation({
      id, user_id: userId, first_name: firstName, last_name: lastName, email, phone, location,
      appointment_date: appointmentDate, appointment_time: time, concerns: JSON.stringify(concerns || []), notes: notes || '',
      is_anonymous: isAnonymous, track_token: trackToken,
      user_agent: device?.userAgent ?? null, browser: device?.browser ?? null, os: device?.os ?? null,
      device_type: device?.deviceType ?? null, ip_address: device?.ipAddress ?? null,
      geo_country: device?.geoCountry ?? null, geo_city: device?.geoCity ?? null, geo_region: device?.geoRegion ?? null,
      ai_analysis: aiAnalysis ? JSON.stringify(aiAnalysis) : null, ai_generated_at: aiAnalysis ? new Date().toISOString() : null,
    })

    await notifyAdminAlert({
      category: 'consultationAlerts',
      customerName: `${firstName} ${lastName}`, customerEmail: email,
      title: 'New consultation request',
      message: `${firstName} ${lastName} requested ${appointmentDate} at ${time}.`,
      referenceType: 'consultation', referenceId: id,
      actionUrl: `/admin/consultations/${id}`,
    })

    // Send confirmation email with dashboard CTA for registered users or
    // private tracking link for anonymous visitors.
    const formattedDate = new Date(`${appointmentDate}T00:00:00.000Z`).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })

    const emailAction = buildConsultationEmailAction({
      isAnonymous,
      appUrl: resolveEmailOrigin(),
      consultationId: id,
      trackToken,
    })

    await sendConsultationConfirmation({
      email,
      firstName,
      location: locationNames[location] || location,
      date: formattedDate,
      time,
      trackUrl: emailAction.trackUrl,
      dashboardUrl: emailAction.dashboardUrl,
    })

    // Enqueue the 1-hour-before reminder. Fire-and-forget — a QStash
    // failure here MUST NOT break the user's confirmation response.
    // The helper logs warnings internally and we ignore the promise.
    void scheduleConsultationReminder(id, appointmentDate, time)

    // Drop an in-app notification so the customer's bell badge lights
    // up the moment they submit. Signed-in customers only — anonymous
    // submissions have no user to attach the notification to.
    if (userId) {
      try {
        await notifyUser({
          userId,
          title: 'Consultation request received',
          message: `Your consultation at ${locationNames[location] || location} on ${formattedDate} at ${time} is pending. We'll confirm shortly.`,
          type: 'status_update',
          referenceType: 'consultation',
          referenceId: id,
          actionUrl: `/dashboard/consultations/${id}`,
          priority: 'normal',
        })
      } catch (err) {
        console.error('consultation notifyUser failed', err)
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Consultation request submitted successfully',
      consultationId: id,
      trackToken,
      isAnonymous,
      analysis: aiAnalysis,
    })

  } catch (error) {
    if (error instanceof ConsultationSlotError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('Consultation error:', error)
    return NextResponse.json(
      { error: 'Failed to submit consultation request' },
      { status: 500 }
    )
  }
}
