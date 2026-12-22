'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import {
  Calendar,
  CalendarPlus,
  Clock,
  Download,
  User,
  Mail,
  Phone,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Check,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
} from 'lucide-react'
import { WizardProgress } from '@/components/booking/wizard/progress'
import { BranchCard } from '@/components/booking/wizard/branch-card'
import HCaptcha, { type HCaptchaRef } from '@/components/shared/hcaptcha'
import { resolvePreferredLocationId } from '@/lib/location-pref'
import { resolveSignedInConsultationIdentity } from '@/lib/consultation-mode'
import { formatAccountSubtitle } from '@/lib/auth-onboarding'

// ---------------------------------------------------------------------------
// /consultation — book a free dermatology consultation.
//
// This page renders inside the regular site chrome (global Header + Footer,
// intro band, step card + summary panel) — the same layout as /booking. An earlier revision wrapped the page in a fixed-position
// "native app" shell with sticky top + bottom bars, but that broke on Chrome
// Android (header / CTA disappearing on viewport resize) and was rolled back
// at the user's request.
//
// Behaviour preserved verbatim from the previous revision:
//   • auth-aware prefill (firstName/lastName/email/phone from /api/auth/me)
//   • preferred-clinic auto-jump to the date step
//   • localStorage draft restore mid-booking
//   • hCaptcha gate on the final review step
//   • POST /api/consultation on confirm
// ---------------------------------------------------------------------------

interface AuthUser {
  id: string
  firstName: string
  lastName: string
  email: string
  phone?: string
  avatarUrl?: string | null
}

const DRAFT_KEY = 'dermaspace-consultation-draft'

// Consultations are offered Wednesday through Saturday only. Keep this
// separate from clinic opening hours: a clinic may be open while the
// consultation team is unavailable.
const CONSULTATION_BOOKING_DAYS = [3, 4, 5, 6]

function isConsultationBookingDate(date: Date | null): boolean {
  return Boolean(date && CONSULTATION_BOOKING_DAYS.includes(date.getDay()))
}

// Calendar selections represent a local calendar day. Sending `toISOString()`
// shifts midnight selections back a day in time zones ahead of UTC (including
// Lagos), which made a selected Wednesday arrive at the API as Tuesday.
function toAppointmentDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const locations = [
  {
    id: 'vi',
    name: 'Victoria Island',
    address: '237b Muri Okunola St, Victoria Island, Lagos',
    image: '/images/spaces-hd/vi-reception-area.jpg',
  },
  {
    id: 'ikoyi',
    name: 'Ikoyi',
    address: '9 Agbeke Rotinwa Cl, Dolphin Extension Estate, Ikoyi, Lagos 106104',
    image: '/images/spaces-hd/ikoyi-reception.jpg',
  },
]

// Shown in the side panel until a branch is picked.
const DEFAULT_PHOTO = '/images/spaces-hd/ikoyi-pedicure-lounge.jpg'

// Opening hours vary by day:
//   Sun & Mon: 1pm – 7pm
//   Tue – Thu: 10am – 7pm
//   Fri & Sat: 10am – 10pm
// The last bookable slot is one hour before closing.
const timeSlots = [
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
  '07:00 PM',
  '08:00 PM',
  '09:00 PM',
]

function getTimeSlotsForDate(date: Date | null): string[] {
  if (!date) return timeSlots.slice(0, 9) // default Tue–Thu window: 10am – 6pm
  const day = date.getDay()
  if (day === 0 || day === 1) {
    // Sun & Mon: 1pm – 7pm → slots 1pm – 6pm
    return ['01:00 PM', '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM', '06:00 PM']
  }
  if (day === 5 || day === 6) {
    // Fri & Sat: 10am – 10pm → slots 10am – 9pm
    return timeSlots
  }
  // Tue – Thu: 10am – 7pm → slots 10am – 6pm
  return timeSlots.slice(0, 9)
}

const concernsList = [
  'Acne & Breakouts',
  'Anti-Aging',
  'Hyperpigmentation',
  'Dry Skin',
  'Oily Skin',
  'Sensitive Skin',
  'Body Treatment',
  'General Consultation',
]

// Map the saved skin-profile preferences (skin type + concerns, set on
// the dashboard) onto the consultation's own "Areas of concern" chips so
// a returning customer never has to re-pick what we already know about
// their skin. The dashboard stores concerns like "Acne" / "Aging" and a
// skin type like "Dry" / "Oily"; both are translated into the chip
// labels this form renders. Anything we can't confidently map is simply
// skipped (no wrong guesses).
const PREFERENCE_CONCERN_MAP: Record<string, string> = {
  // Saved concerns
  acne: 'Acne & Breakouts',
  aging: 'Anti-Aging',
  'anti-aging': 'Anti-Aging',
  hyperpigmentation: 'Hyperpigmentation',
  dehydration: 'Dry Skin',
  // Saved skin types
  dry: 'Dry Skin',
  oily: 'Oily Skin',
  sensitive: 'Sensitive Skin',
}

function mapPreferencesToConcerns(
  skinType: string | undefined,
  concerns: string[] | undefined,
): string[] {
  const out = new Set<string>()
  for (const c of concerns ?? []) {
    const hit = PREFERENCE_CONCERN_MAP[c.trim().toLowerCase()]
    if (hit && concernsList.includes(hit)) out.add(hit)
  }
  if (skinType) {
    const hit = PREFERENCE_CONCERN_MAP[skinType.trim().toLowerCase()]
    if (hit && concernsList.includes(hit)) out.add(hit)
  }
  return Array.from(out)
}

const TOTAL_STEPS = 4
const STEP_LABELS = ['Location', 'Date & Time', 'Details', 'Confirm']
const PROGRESS_STEPS = STEP_LABELS.map((label) => ({ key: label, label }))
const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export default function ConsultationPage() {
  const router = useRouter()

  const [step, setStep] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submissionError, setSubmissionError] = useState('')
  const [isSubmitted, setIsSubmitted] = useState(false)
  // Set from the submit response so the confirmation screen can offer
  // a private tracking link (anonymous) or the dashboard detail page (signed-in).
  const [consultationId, setConsultationId] = useState<string | null>(null)
  const [trackToken, setTrackToken] = useState<string | null>(null)
  const [submittedAnonymous, setSubmittedAnonymous] = useState(false)
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [captchaToken, setCaptchaToken] = useState('')
  const captchaRef = useRef<HCaptchaRef>(null)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [draftRestored, setDraftRestored] = useState(false)
  const [locationPrefilled, setLocationPrefilled] = useState(false)
  const [concernsPrefilled, setConcernsPrefilled] = useState(false)

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    location: '',
    date: null as Date | null,
    time: '',
    concerns: [] as string[],
    notes: '',
  })

  // Hydrate: auth + saved draft + preferred-clinic auto-jump.
  useEffect(() => {
    let cancelled = false
    const init = async () => {
      let draft: Partial<typeof formData> | null = null
      try {
        const raw = localStorage.getItem(DRAFT_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as typeof formData & {
            date?: string | null
          }
          draft = {
            ...parsed,
            date: parsed.date ? new Date(parsed.date) : null,
          }
        }
      } catch {
        /* ignore corrupt draft */
      }

      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' })
        if (!cancelled && res.ok) {
          const data = await res.json()
          if (data.user) setUser(data.user as AuthUser)

          // The preference is stored as a display name ("Victoria
          // Island"); resolve it against our slug-keyed locations so the
          // clinic actually auto-selects for returning customers.
          const resolvedPrefId = resolvePreferredLocationId(
            data?.preferences?.preferredLocation,
            locations,
          )
          const isValidPref = Boolean(resolvedPrefId)

          const resolvedLocation =
            draft?.location && draft.location !== ''
              ? draft.location
              : resolvedPrefId ?? ''

          // Pre-fill the "Areas of concern" chips from the saved skin
          // profile so we don't ask the user to describe their skin all
          // over again. Only when the draft doesn't already carry its
          // own concern selection.
          const mappedConcerns = mapPreferencesToConcerns(
            data?.preferences?.skinType,
            data?.preferences?.concerns,
          )
          const draftHasConcerns =
            Array.isArray(draft?.concerns) && draft!.concerns!.length > 0
          const resolvedConcerns = draftHasConcerns
            ? draft!.concerns!
            : mappedConcerns

          if (data.user && !cancelled) {
            const identity = resolveSignedInConsultationIdentity({
              user: data.user,
              draft,
            })
            setFormData((prev) => ({
              ...prev,
              firstName: identity.firstName || prev.firstName,
              lastName: identity.lastName || prev.lastName,
              email: identity.email || prev.email,
              phone: identity.phone || prev.phone,
              location: resolvedLocation || prev.location,
              date: draft?.date ?? prev.date,
              time: draft?.time ?? prev.time,
              concerns: resolvedConcerns,
              notes: draft?.notes ?? prev.notes,
            }))
            if (!draftHasConcerns && mappedConcerns.length > 0) {
              setConcernsPrefilled(true)
            }
          } else if (draft) {
            setFormData((prev) => ({ ...prev, ...draft }))
          }

          if (!cancelled && isValidPref) {
            setLocationPrefilled(true)
            // Advance past the location step whenever we have a valid
            // preferred clinic — whether the draft was empty or already
            // had the preferred location saved. Drafts pointing at a
            // later step are left alone by the Math.max guard below.
            setStep((s) => Math.max(s, 2))
          }
        } else if (draft && !cancelled) {
          setFormData((prev) => ({ ...prev, ...draft }))
        }
      } catch {
        if (draft && !cancelled) {
          setFormData((prev) => ({ ...prev, ...draft }))
        }
      } finally {
        if (!cancelled) {
          setAuthChecked(true)
          setDraftRestored(Boolean(draft))
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [])

  // Persist draft on every change after hydration.
  useEffect(() => {
    if (!authChecked) return
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          ...formData,
          date: formData.date?.toISOString() ?? null,
        }),
      )
    } catch {
      /* quota */
    }
  }, [formData, authChecked])

  // Calendar helpers
  const { firstDay, daysInMonth } = useMemo(() => {
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const fd = new Date(year, month, 1).getDay()
    const dim = new Date(year, month + 1, 0).getDate()
    return { firstDay: fd, daysInMonth: dim }
  }, [currentMonth])

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const isDateDisabled = (day: number) => {
    const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day)
    if (date < today) return true // Disable past dates
    return !isConsultationBookingDate(date)
  }

  const formatDate = (date: Date) =>
    date.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })

  const handleConcernToggle = (concern: string) => {
    setFormData((prev) => ({
      ...prev,
      concerns: prev.concerns.includes(concern)
        ? prev.concerns.filter((c) => c !== concern)
        : [...prev.concerns, concern],
    }))
  }

  const canProceed = () => {
    switch (step) {
      case 1:
        return formData.location !== ''
      case 2:
        return isConsultationBookingDate(formData.date) && formData.time !== ''
      case 3:
        return Boolean(
          formData.firstName &&
            formData.lastName &&
            formData.email &&
            formData.phone,
        )
      default:
        return true
    }
  }

  const goNext = () => {
    if (!canProceed()) return
    setStep((s) => Math.min(TOTAL_STEPS, s + 1))
  }
  const goBack = () => {
    if (step === TOTAL_STEPS) {
      setCaptchaToken('')
      setSubmissionError('')
    }
    if (step > 1) setStep((s) => s - 1)
    else router.back()
  }

  const requiresCaptcha = authChecked && !user
  const isCaptchaSatisfied = !requiresCaptcha || Boolean(captchaToken.trim())

  const handleSubmit = async () => {
    if (!authChecked) return

    if (!formData.date || !isConsultationBookingDate(formData.date)) {
      setSubmissionError('Please select a Wednesday through Saturday appointment date.')
      return
    }

    if (requiresCaptcha && !captchaToken.trim()) {
      setSubmissionError('Please complete the captcha verification before confirming your booking.')
      return
    }

    setIsSubmitting(true)
    setSubmissionError('')
    try {
      const res = await fetch('/api/consultation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          date: toAppointmentDate(formData.date),
          captchaToken: captchaToken.trim(),
        }),
      })
      if (res.ok) {
        try {
          localStorage.removeItem(DRAFT_KEY)
        } catch {
          /* ignore */
        }
        try {
          const data = await res.json()
          setConsultationId(data.consultationId ?? null)
          setTrackToken(data.trackToken ?? null)
          // Fall back to the client-side auth check if the API doesn't
          // report it, so signed-in users always see the dashboard CTA.
          setSubmittedAnonymous(
            typeof data.isAnonymous === 'boolean' ? data.isAnonymous : !user,
          )
        } catch {
          setSubmittedAnonymous(!user)
        }
        setIsSubmitted(true)
      } else {
        const data = await res.json().catch(() => null)
        setSubmissionError(
          data?.error || 'We could not submit your consultation. Please try again.',
        )
        if (requiresCaptcha) {
          setCaptchaToken('')
          captchaRef.current?.reset()
        }
      }
    } catch {
      setSubmissionError('Something went wrong. Please check your connection and try again.')
      if (requiresCaptcha) {
        setCaptchaToken('')
        captchaRef.current?.reset()
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const selectedLocation = locations.find((l) => l.id === formData.location)
  const stepCopy = [
    {
      title: 'Choose your branch',
      hint: "Pick the Dermaspace location that's closest to you.",
    },
    {
      title: 'Pick a date & time',
      hint: 'Consultations are available Wednesday through Saturday.',
    },
    {
      title: 'Your details',
      hint: user
        ? "We've prefilled these from your account. Edit anything you'd like for this booking."
        : 'Tell us a bit about you so we can confirm your slot.',
    },
    {
      title: 'Confirm your booking',
      hint: 'Take a quick look — you can still go back and tweak anything.',
    },
  ][step - 1]

  // ---------------------------------------------------------------------------
  // SUBMITTED state
  // ---------------------------------------------------------------------------
  if (isSubmitted) {
    return (
      <main className="min-h-screen bg-[#FBF9FC]">
        <Header />
        <div className="mx-auto max-w-xl px-4 py-10 sm:py-14">
          <div className="text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#7B2D8E] text-white">
              <Check className="h-7 w-7" strokeWidth={2.5} />
            </span>
            <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B2D8E]">
              Consultation requested
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-gray-900 text-balance sm:text-4xl">
              You&apos;re all set, {formData.firstName}!
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-gray-600 text-pretty sm:text-[15px]">
              Your consultation request has been received, and your personalised
              AI skin analysis is ready. We&apos;ll send a confirmation email
              shortly and our team will reach out within 24 hours to lock in your
              appointment.
            </p>
          </div>

          <div className="mt-8 overflow-hidden rounded-3xl border border-gray-100 bg-white">
            {selectedLocation ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selectedLocation.image}
                alt={`Dermaspace ${selectedLocation.name}`}
                className="aspect-[16/7] w-full object-cover"
              />
            ) : null}
            <dl className="divide-y divide-gray-100 px-5 sm:px-6">
              <DetailRow
                icon={<MapPin className="h-4 w-4" />}
                label="Branch"
                primary={selectedLocation?.name ?? ''}
                secondary={selectedLocation?.address}
              />
              <DetailRow
                icon={<Calendar className="h-4 w-4" />}
                label="Date"
                primary={formData.date ? formatDate(formData.date) : ''}
              />
              <DetailRow
                icon={<Clock className="h-4 w-4" />}
                label="Time"
                primary={formData.time}
              />
            </dl>
            <div className="border-t border-gray-100 p-5 sm:p-6">
              <AddToCalendar
                title="Dermaspace Consultation"
                description={`Free dermatology consultation at Dermaspace ${
                  selectedLocation?.name ?? ''
                }.${formData.notes ? `\n\nNotes: ${formData.notes}` : ''}`}
                location={selectedLocation?.address ?? ''}
                date={formData.date}
                time={formData.time}
              />
            </div>
          </div>

          {submittedAnonymous ? (
            <>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                {trackToken && (
                  <Link
                    href={`/consultation/track/${trackToken}`}
                    className="inline-flex h-12 items-center justify-center rounded-full bg-[#7B2D8E] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A]"
                  >
                    View your skin analysis
                  </Link>
                )}
                <Link
                  href="/"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-gray-200 bg-white px-7 text-sm font-semibold text-gray-800 transition-colors hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E]"
                >
                  Back to Home
                </Link>
              </div>

              {/* Gentle sign-up nudge — no dashboard for anonymous users. */}
              <div className="mt-6 rounded-2xl border border-[#7B2D8E]/15 bg-white p-5">
                <p className="text-sm font-semibold text-gray-900">
                  Get a more personalised experience
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-gray-600 text-pretty">
                  Create a free account to save your skin profile and keep all
                  your consultations and recommendations in one place.
                </p>
                <Link
                  href="/signup"
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#7B2D8E] transition-colors hover:text-[#5A1D6A]"
                >
                  Create an account
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {trackToken && (
                <p className="mt-4 text-center text-[12px] text-gray-500 text-pretty">
                  Tip: bookmark your analysis page — we&apos;ve also emailed you
                  the private link so you can check your status anytime.
                </p>
              )}
            </>
          ) : (
            <>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  href={
                    consultationId
                      ? `/dashboard/consultations/${consultationId}`
                      : '/dashboard/consultations'
                  }
                  className="inline-flex h-12 items-center justify-center rounded-full bg-[#7B2D8E] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A]"
                >
                  View in Dashboard
                </Link>
                <Link
                  href="/"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-gray-200 bg-white px-7 text-sm font-semibold text-gray-800 transition-colors hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E]"
                >
                  Back to Home
                </Link>
              </div>
              <p className="mt-4 text-center text-[12px] text-gray-500 text-pretty">
                Your consultation and personalised AI skin analysis are saved
                to your Dermaspace account.
              </p>
            </>
          )}
        </div>
        <Footer />
      </main>
    )
  }

  // ---------------------------------------------------------------------------
  // BOOKING flow
  // ---------------------------------------------------------------------------
  return (
    <main className="min-h-screen bg-[#FBF9FC]">
      <Header />

      {/* Intro — editorial title on white, in the site's serif. */}
      <section className="border-b border-[#7B2D8E]/10 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8 lg:py-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B2D8E]">
            Free consultation
          </p>
          <h1 className="mt-2 font-serif text-[28px] font-semibold leading-tight tracking-tight text-gray-900 text-balance sm:text-4xl">
            Book your consultation
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-gray-600 text-pretty sm:text-[15px]">
            Sit down with our skin team, talk through your goals and leave with a
            personalised plan. Complimentary, with no obligation.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-5 sm:py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8 lg:py-10">
        <div className="min-w-0">
          {/* Persistent signed-in account indicator across all steps */}
          {user && (
            <div className="mb-3 flex items-center gap-3 rounded-2xl border border-gray-100 bg-white px-4 py-3">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7B2D8E] text-[13px] font-semibold text-white"
              >
                {(user.firstName?.[0] ?? '').toUpperCase()}
                {(user.lastName?.[0] ?? '').toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-gray-900">
                  Booking as {user.firstName} {user.lastName}
                  {formatAccountSubtitle(user) ? (
                    <span className="font-normal text-gray-500">
                      {' '}· {formatAccountSubtitle(user)}
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-[12px] text-gray-500 text-pretty">
                  Your consultation and AI skin analysis will save directly to your dashboard — no tracking link needed.
                </p>
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-gray-100 bg-white p-4 sm:p-7">
            <WizardProgress
              steps={PROGRESS_STEPS}
              current={step - 1}
              ariaLabel="Consultation progress"
            />

            <header className="mt-6 sm:mt-8">
              <h2 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">
                {stepCopy.title}
              </h2>
              <p className="mt-1 text-sm text-gray-500 text-pretty">{stepCopy.hint}</p>
              {/* Draft + preferred-clinic hints */}
              {draftRestored && step === 1 && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#7B2D8E]">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Picked up where you left off
                </p>
              )}
              {locationPrefilled && step === 2 && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#7B2D8E]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  Using your preferred branch
                  {selectedLocation ? `: ${selectedLocation.name}` : ''}
                </p>
              )}
            </header>

            <div className="mt-5 sm:mt-6">
              {/* STEP 1 — Location */}
              {step === 1 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                  {locations.map((location) => (
                    <BranchCard
                      key={location.id}
                      name={location.name}
                      address={location.address}
                      image={location.image}
                      selected={formData.location === location.id}
                      onSelect={() =>
                        setFormData((prev) => {
                          // Keep a previous selection only when consultations
                          // are available on that day.
                          const dateStillValid = isConsultationBookingDate(prev.date)
                          return {
                            ...prev,
                            location: location.id,
                            date: dateStillValid ? prev.date : null,
                            time: dateStillValid ? prev.time : '',
                          }
                        })
                      }
                    />
                  ))}
                </div>
              )}

              {/* STEP 2 — Date & Time */}
              {step === 2 && (
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_230px] lg:gap-5">
                  {/* Calendar */}
                  <div className="rounded-2xl border border-gray-100 p-4 sm:p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[15px] font-semibold text-gray-900">
                        {currentMonth.toLocaleDateString('en-US', {
                          month: 'long',
                          year: 'numeric',
                        })}
                      </h3>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCurrentMonth(
                              new Date(
                                currentMonth.getFullYear(),
                                currentMonth.getMonth() - 1,
                              ),
                            )
                          }
                          aria-label="Previous month"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 text-gray-600 transition-colors hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E]"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCurrentMonth(
                              new Date(
                                currentMonth.getFullYear(),
                                currentMonth.getMonth() + 1,
                              ),
                            )
                          }
                          aria-label="Next month"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 text-gray-600 transition-colors hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E]"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-7 gap-1">
                      {WEEKDAY_INITIALS.map((day, i) => (
                        <div
                          key={`${day}-${i}`}
                          className="py-1 text-center text-[11px] font-medium text-gray-400"
                        >
                          {day}
                        </div>
                      ))}
                    </div>

                    <div className="mt-1 grid grid-cols-7 gap-1">
                      {Array.from({ length: firstDay }).map((_, i) => (
                        <div key={`empty-${i}`} />
                      ))}
                      {Array.from({ length: daysInMonth }).map((_, i) => {
                        const day = i + 1
                        const date = new Date(
                          currentMonth.getFullYear(),
                          currentMonth.getMonth(),
                          day,
                        )
                        const isSelected =
                          formData.date?.toDateString() === date.toDateString()
                        const isToday = date.getTime() === today.getTime()
                        const disabled = isDateDisabled(day)
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() =>
                              !disabled &&
                              setFormData((prev) => ({
                                ...prev,
                                date,
                                // Clear the time if it's outside the new day's
                                // opening window (hours differ per weekday).
                                time: getTimeSlotsForDate(date).includes(prev.time)
                                  ? prev.time
                                  : '',
                              }))
                            }
                            disabled={disabled}
                            aria-pressed={isSelected}
                            className={`relative mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-full text-sm transition-colors ${
                              isSelected
                                ? 'bg-[#7B2D8E] font-semibold text-white'
                                : disabled
                                  ? 'cursor-not-allowed text-gray-300'
                                  : 'font-medium text-gray-900 hover:bg-[#7B2D8E]/10'
                            }`}
                          >
                            {day}
                            {isToday && (
                              <span
                                aria-hidden="true"
                                className={`absolute bottom-1 h-1 w-1 rounded-full ${
                                  isSelected ? 'bg-white' : 'bg-[#7B2D8E]'
                                }`}
                              />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Time slots */}
                  <div className="rounded-2xl border border-gray-100 p-4 sm:p-5">
                    <h3 className="text-[15px] font-semibold text-gray-900">Time</h3>
                    <p className="mt-0.5 text-[12px] text-gray-500">
                      {formData.date
                        ? formData.date.toLocaleDateString('en-US', {
                            weekday: 'long',
                            month: 'long',
                            day: 'numeric',
                          })
                        : 'Pick a date, then a time.'}
                    </p>
                    <div className="mt-4 grid grid-cols-3 gap-2 lg:grid-cols-2">
                      {getTimeSlotsForDate(formData.date).map((time) => {
                        const selected = formData.time === time
                        return (
                          <button
                            key={time}
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({ ...prev, time }))
                            }
                            aria-pressed={selected}
                            className={`h-11 rounded-xl border text-[13px] font-medium tabular-nums transition-colors ${
                              selected
                                ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
                                : 'border-gray-200 bg-white text-gray-900 hover:border-[#7B2D8E] hover:text-[#7B2D8E]'
                            }`}
                          >
                            {time}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3 — Personal Details */}
              {step === 3 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field
                      icon={<User className="h-4 w-4" />}
                      label="First Name"
                      value={formData.firstName}
                      onChange={(v) =>
                        setFormData((prev) => ({ ...prev, firstName: v }))
                      }
                      placeholder="Jane"
                    />
                    <Field
                      icon={<User className="h-4 w-4" />}
                      label="Last Name"
                      value={formData.lastName}
                      onChange={(v) =>
                        setFormData((prev) => ({ ...prev, lastName: v }))
                      }
                      placeholder="Doe"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field
                      icon={<Mail className="h-4 w-4" />}
                      label="Email"
                      type="email"
                      value={formData.email}
                      onChange={(v) => setFormData((prev) => ({ ...prev, email: v }))}
                      placeholder="you@email.com"
                    />
                    <Field
                      icon={<Phone className="h-4 w-4" />}
                      label="Phone"
                      type="tel"
                      value={formData.phone}
                      onChange={(v) => setFormData((prev) => ({ ...prev, phone: v }))}
                      placeholder="+234 000 000 0000"
                    />
                  </div>

                  <div className="border-t border-gray-100 pt-5">
                    <p className="text-sm font-semibold text-gray-900">
                      Areas of concern{' '}
                      <span className="font-normal text-gray-400">(optional)</span>
                    </p>
                    <p className="mt-0.5 text-[12px] text-gray-500">
                      {concernsPrefilled
                        ? 'Filled in from your skin profile — tap to adjust.'
                        : 'Choose any that apply.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {concernsList.map((concern) => {
                        const selected = formData.concerns.includes(concern)
                        return (
                          <button
                            key={concern}
                            type="button"
                            onClick={() => handleConcernToggle(concern)}
                            aria-pressed={selected}
                            className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-[13px] font-medium transition-colors ${
                              selected
                                ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
                                : 'border-gray-200 bg-white text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E]'
                            }`}
                          >
                            {selected && (
                              <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                            )}
                            {concern}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="consultation-notes"
                      className="mb-1.5 block text-xs font-medium text-gray-700"
                    >
                      Notes <span className="font-normal text-gray-400">(optional)</span>
                    </label>
                    <textarea
                      id="consultation-notes"
                      value={formData.notes}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, notes: e.target.value }))
                      }
                      rows={3}
                      className="w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm placeholder:text-gray-400 focus:border-[#7B2D8E] focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20"
                      placeholder="Anything you'd like the team to know…"
                    />
                  </div>
                </div>
              )}

              {/* STEP 4 — Confirmation */}
              {step === 4 && (
                <div className="space-y-5">
                  <dl className="divide-y divide-gray-100 rounded-2xl border border-gray-100 px-4 sm:px-5">
                    <SummaryRow
                      label="Branch"
                      primary={selectedLocation?.name ?? ''}
                      secondary={selectedLocation?.address}
                    />
                    <SummaryRow
                      label="Date"
                      primary={formData.date ? formatDate(formData.date) : ''}
                    />
                    <SummaryRow label="Time" primary={formData.time} />
                    <SummaryRow
                      label="Name"
                      primary={`${formData.firstName} ${formData.lastName}`}
                    />
                    <SummaryRow
                      label="Contact"
                      primary={formData.email}
                      secondary={formData.phone}
                    />
                    {formData.concerns.length > 0 && (
                      <SummaryRow
                        label="Concerns"
                        primary={formData.concerns.join(', ')}
                      />
                    )}
                    {formData.notes.trim() && (
                      <SummaryRow label="Notes" primary={formData.notes.trim()} />
                    )}
                  </dl>

                  {requiresCaptcha && (
                    <div className="space-y-2">
                      <HCaptcha
                        ref={captchaRef}
                        onVerify={(token) => {
                          setCaptchaToken(token)
                          setSubmissionError('')
                        }}
                        onExpire={() => setCaptchaToken('')}
                        onError={() => {
                          setCaptchaToken('')
                          setSubmissionError(
                            'Security check could not load. Please retry the captcha before submitting.',
                          )
                        }}
                      />
                      {!captchaToken.trim() && (
                        <p className="text-center text-xs text-gray-500">
                          Complete the security check above to confirm your booking.
                        </p>
                      )}
                    </div>
                  )}

                  {submissionError && (
                    <p
                      role="alert"
                      className="rounded-2xl bg-red-50 px-4 py-3 text-center text-[13px] font-medium text-red-700"
                    >
                      {submissionError}
                    </p>
                  )}

                  <p className="text-center text-[12px] leading-relaxed text-gray-500 text-pretty">
                    By confirming you agree to receive appointment confirmations and
                    reminders via email and SMS. This consultation is complimentary
                    with no obligation.
                  </p>
                </div>
              )}
            </div>

            {/* Navigation */}
            <div className="mt-6 flex items-center gap-3 border-t border-gray-100 pt-5 sm:mt-8 sm:pt-6">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={goBack}
                  className="inline-flex h-12 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-gray-600 transition-colors hover:text-gray-900"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
              ) : null}
              <span className="ml-auto" />

              {step < TOTAL_STEPS ? (
                <button
                  type="button"
                  onClick={goNext}
                  disabled={!canProceed()}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#7B2D8E] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[#7B2D8E]"
                >
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting || !authChecked || !isCaptchaSatisfied}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#7B2D8E] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[#7B2D8E]"
                >
                  {isSubmitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Confirming…
                    </>
                  ) : (
                    <>
                      Confirm Booking
                      <Check className="h-4 w-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Side panel (desktop) — branch photo + live summary. */}
        <aside
          className="hidden self-start lg:sticky lg:top-24 lg:block"
          aria-label="Your consultation"
        >
          <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedLocation?.image ?? DEFAULT_PHOTO}
              alt={
                selectedLocation
                  ? `Dermaspace ${selectedLocation.name}`
                  : 'Dermaspace studio lounge'
              }
              className="aspect-[4/3] w-full bg-[#F7F2FA] object-cover"
            />
            <div className="p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7B2D8E]">
                Your consultation
              </p>
              <dl className="mt-3 divide-y divide-gray-100 text-sm">
                <PanelRow label="Branch" value={selectedLocation?.name} />
                <PanelRow
                  label="Date"
                  value={
                    formData.date
                      ? formData.date.toLocaleDateString('en-US', {
                          weekday: 'short',
                          month: 'long',
                          day: 'numeric',
                        })
                      : undefined
                  }
                />
                <PanelRow label="Time" value={formData.time || undefined} />
              </dl>
              <ul className="mt-2 space-y-2.5 border-t border-gray-100 pt-5 text-[13px] text-gray-600">
                {[
                  'Complimentary, with no obligation',
                  'Wednesday to Saturday at both branches',
                  'Personalised AI skin analysis included',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#7B2D8E]" strokeWidth={2.5} aria-hidden="true" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>

      <Footer />
    </main>
  )
}

// ---------------------------------------------------------------------------
// Local helper components
// ---------------------------------------------------------------------------
function Field({
  icon,
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
}: {
  icon: React.ReactNode
  label: string
  type?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-gray-700">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
          {icon}
        </span>
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-12 w-full rounded-xl border border-gray-200 pl-10 pr-4 text-sm placeholder:text-gray-400 focus:border-[#7B2D8E] focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20"
        />
      </span>
    </label>
  )
}

// ---------------------------------------------------------------------------
// AddToCalendar — twin CTAs that drop the freshly-confirmed
// consultation straight into the user's calendar.
//
// We support two flows so every device "just works":
//   1. Google Calendar — opens calendar.google.com in a new tab with
//      the event pre-filled. Best for desktop + Android users who
//      live in Google Calendar.
//   2. .ics download    — generates a small RFC 5545 file the OS
//      hands off to Apple Calendar / Outlook / Fantastical / etc.
//      This is the path iOS Safari uses.
//
// All values are static strings produced from the booking form, so
// nothing user-controlled is ever interpolated as HTML — the .ics
// stays plain text and the Google Calendar URL is URL-encoded.
// ---------------------------------------------------------------------------
function AddToCalendar({
  title,
  description,
  location,
  date,
  time,
}: {
  title: string
  description: string
  location: string
  date: Date | null
  time: string
}) {
  // Bail-out: we can't build a calendar entry without both a date and
  // a time. The success state should always have these (the form
  // gates `Continue` on them), but defensive coding here means a
  // partial draft never produces a broken Google URL.
  if (!date || !time) return null

  // Parse "10:00 AM" / "01:00 PM" → 24h hours + minutes. We trust the
  // hard-coded `timeSlots` array as the only source of values.
  const parseSlot = (slot: string): { hours: number; minutes: number } => {
    const match = slot.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
    if (!match) return { hours: 10, minutes: 0 }
    let hours = parseInt(match[1], 10)
    const minutes = parseInt(match[2], 10)
    const meridiem = match[3].toUpperCase()
    if (meridiem === 'PM' && hours !== 12) hours += 12
    if (meridiem === 'AM' && hours === 12) hours = 0
    return { hours, minutes }
  }

  const { hours, minutes } = parseSlot(time)
  const start = new Date(date)
  start.setHours(hours, minutes, 0, 0)
  // Consultations run ~30 minutes — same default the email reminder
  // uses, so the calendar block lines up with the prep window we send
  // customers.
  const end = new Date(start.getTime() + 30 * 60 * 1000)

  // YYYYMMDDTHHMMSS — RFC 5545 floating local time (no Z suffix) so
  // Google + Apple show the time the user picked rather than shifting
  // it to whichever timezone they happen to be in when they import.
  const fmt = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0')
    return (
      `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
      `T${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
    )
  }

  const startStr = fmt(start)
  const endStr = fmt(end)

  const googleUrl =
    `https://calendar.google.com/calendar/render?action=TEMPLATE` +
    `&text=${encodeURIComponent(title)}` +
    `&dates=${startStr}/${endStr}` +
    `&details=${encodeURIComponent(description)}` +
    `&location=${encodeURIComponent(location)}`

  const downloadIcs = () => {
    // RFC 5545 line endings are CRLF. Escape commas, semicolons and
    // newlines inside DESCRIPTION / LOCATION so importers don't
    // mis-parse the multi-line notes.
    const escape = (s: string) =>
      s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')

    const uid = `${Date.now()}@dermaspaceng.com`
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Dermaspace//Consultation//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${startStr}`,
      `DTEND:${endStr}`,
      `SUMMARY:${escape(title)}`,
      `DESCRIPTION:${escape(description)}`,
      `LOCATION:${escape(location)}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Reminder',
      'TRIGGER:-PT1H',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n')

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'dermaspace-consultation.ics'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div>
      <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        <CalendarPlus className="h-4 w-4 text-[#7B2D8E]" />
        Add to your calendar
      </p>
      <p className="mt-1 text-[12px] text-gray-500 text-pretty">
        Don&apos;t miss your appointment — drop it into your calendar in one tap.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <a
          href={googleUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-gray-200 bg-white px-4 text-[13px] font-semibold text-gray-800 transition-colors hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E]"
        >
          <Calendar className="h-4 w-4" />
          Google Calendar
        </a>
        <button
          type="button"
          onClick={downloadIcs}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-gray-200 bg-white px-4 text-[13px] font-semibold text-gray-800 transition-colors hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E]"
        >
          <Download className="h-4 w-4" />
          Apple / Outlook (.ics)
        </button>
      </div>
    </div>
  )
}

// Two-column summary row used on the confirm step.
function SummaryRow({
  label,
  primary,
  secondary,
}: {
  label: string
  primary: string
  secondary?: string
}) {
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 py-3.5 sm:grid-cols-[120px_minmax(0,1fr)]">
      <dt className="text-[13px] text-gray-500">{label}</dt>
      <dd className="min-w-0 text-sm">
        <p className="break-words font-medium text-gray-900">{primary}</p>
        {secondary && <p className="mt-0.5 text-[12px] text-gray-500">{secondary}</p>}
      </dd>
    </div>
  )
}

// Icon row used on the confirmation screen.
function DetailRow({
  icon,
  label,
  primary,
  secondary,
}: {
  icon: React.ReactNode
  label: string
  primary: string
  secondary?: string
}) {
  return (
    <div className="flex items-start gap-3 py-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E]">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-[12px] text-gray-500">{label}</dt>
        <dd className="text-sm font-semibold text-gray-900">{primary}</dd>
        {secondary && <dd className="mt-0.5 text-[12px] text-gray-500">{secondary}</dd>}
      </div>
    </div>
  )
}

// Label / value row for the side panel.
function PanelRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-[12px] text-gray-500">{label}</dt>
      <dd className={value ? 'text-right font-medium text-gray-900' : 'text-gray-400'}>
        {value || 'Not chosen yet'}
      </dd>
    </div>
  )
}
