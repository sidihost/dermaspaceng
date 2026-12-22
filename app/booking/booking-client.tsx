'use client'

// ---------------------------------------------------------------------------
// /app/booking/booking-client.tsx
//
// The 5-step appointment booking wizard.
//
//   1. Location  → which clinic
//   2. Services  → what to book
//   3. Date/Time → when
//   4. Review    → confirm details + pay (wallet | Paystack)
//   5. Done      → handled at /booking/[reference]?status=success
//
// Steps live in their own files under `components/booking/wizard/*`
// to keep this orchestrator under 300 lines and focused on:
//   - Step state (which step is current, can the user advance?)
//   - Loading the things needed by all steps (locations, viewer)
//   - Submitting to /api/bookings/initiate and routing the user to
//     the right next page (Paystack URL or local success URL)
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import useSWR, { mutate as globalMutate } from 'swr'

import SignInModal from '@/components/auth/signin-modal'
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  AlertCircle,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react'

import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'

import { WizardProgress } from '@/components/booking/wizard/progress'
import { LocationStep } from '@/components/booking/wizard/location-step'
import { ServicesStep } from '@/components/booking/wizard/services-step'
import { DateTimeStep } from '@/components/booking/wizard/datetime-step'
import {
  ReviewStep,
  type AppliedVoucherState,
  type BookingRecurrence,
} from '@/components/booking/wizard/review-step'
import { branchPhoto } from '@/components/booking/wizard/branch-card'
import type {
  WizardLocation,
  WizardServiceChoice,
} from '@/components/booking/wizard/types'
import {
  loadBookingDraft,
  saveBookingDraft,
  clearBookingDraft,
  reconcileServicesWithCatalog,
  type WizardStepKey,
} from '@/components/booking/wizard/use-booking-draft'
import { SERVICES_CATALOG, type CatalogCategory } from '@/lib/services-catalog'
import { resolvePreferredLocationId } from '@/lib/location-pref'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const ALL_STEPS = [
  { key: 'location', label: 'Location' },
  { key: 'services', label: 'Services' },
  { key: 'datetime', label: 'Date & Time' },
  { key: 'review', label: 'Review' },
] as const

type StepKey = (typeof ALL_STEPS)[number]['key']

// Title + one-line guidance shown at the top of each step card.
const STEP_COPY: Record<StepKey, { title: string; hint: string }> = {
  location: {
    title: 'Choose your branch',
    hint: 'Both studios offer the same team and the same care.',
  },
  services: {
    title: 'Choose your treatments',
    hint: 'Add one or more — your total updates as you go.',
  },
  datetime: {
    title: 'Pick a date & time',
    hint: 'Only times that are still open are shown.',
  },
  review: {
    title: 'Review & pay',
    hint: 'Check the details, then confirm your appointment.',
  },
}

// Shown in the side panel until a branch with its own photo is picked.
const DEFAULT_BRANCH_PHOTO = '/images/spaces-hd/vi-reception-area.jpg'

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(kobo / 100)

function formatDateLabel(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

interface AuthMeResponse {
  user?: {
    id: string
    firstName: string
    lastName: string
    email: string
    phone?: string | null
  }
  // /api/auth/me exposes saved customer preferences at the top
  // level (mirrors the dashboard's prefs panel). The booking flow
  // only cares about `preferredLocation` so it can short-circuit
  // the location step for returning customers.
  preferences?: {
    preferredLocation?: string | null
  } | null
}

const catalogFetcher = (url: string) =>
  fetch(url)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('catalog'))))
    .then(
      (body) =>
        ((body?.catalog as CatalogCategory[] | undefined) ??
          SERVICES_CATALOG) as CatalogCategory[],
    )

export default function BookingClient() {
  // Eagerly load any saved draft from localStorage *before* the first
  // render so the user never sees the empty wizard flash followed by
  // their previous state being restored — that single-frame jump
  // feels broken on mobile.
  const initialDraft = useMemo(() => loadBookingDraft(), [])
  const hadInitialDraft = Boolean(initialDraft)

  const [step, setStep] = useState<StepKey>(
    (initialDraft?.step as StepKey | undefined) ?? 'location',
  )

  // Load locations + viewer up front. SWR caches across renders so
  // `?initiate=fail` re-renders won't re-fetch. We revalidate on
  // focus/reconnect so admin edits to clinic hours or new locations
  // surface the next time the customer brings the tab forward.
  const { data: locationsData, isLoading: locationsLoading } = useSWR<{
    locations: WizardLocation[]
  }>('/api/bookings/locations', fetcher, {
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
  })
  const locations = locationsData?.locations ?? []

  // Subscribe to the catalog in the orchestrator (separate from the
  // copy ServicesStep renders against) so we can reconcile saved
  // selections against admin changes the moment they arrive. Both
  // hooks share the SWR cache key, so this isn't a second request —
  // it's the same network call, observed from two places.
  const { data: catalog = SERVICES_CATALOG } = useSWR<CatalogCategory[]>(
    '/api/services-catalog',
    catalogFetcher,
    {
      fallbackData: SERVICES_CATALOG as CatalogCategory[],
      revalidateOnFocus: true,
      revalidateOnReconnect: true,
      // Keep the catalog warm without hammering the API — 60s
      // matches the route's `revalidate = 60`, so this is a cache
      // hit at the edge most of the time.
      refreshInterval: 60_000,
    },
  )

  const { data: meData } = useSWR<AuthMeResponse>('/api/auth/me', fetcher, {
    revalidateOnFocus: false,
  })
  const me = meData?.user
  // Preferred-clinic preference set on the dashboard. It is stored as a
  // display NAME ("Victoria Island"), while our locations are keyed by
  // id/slug ("vi") — so we resolve it against the live location list
  // rather than comparing the raw string (which never matched and broke
  // the auto-select for every returning customer).
  const preferredLocationId = useMemo(
    () => resolvePreferredLocationId(meData?.preferences?.preferredLocation, locations),
    [meData?.preferences?.preferredLocation, locations],
  )

  // Wizard state (seeded from the draft when present so a returning
  // user lands on the same step with the same selections, dates,
  // contact details, voucher and recurrence still intact).
  const [locationId, setLocationId] = useState<string | null>(
    initialDraft?.locationId ?? null,
  )
  const [services, setServices] = useState<WizardServiceChoice[]>(
    initialDraft?.services ?? [],
  )
  const [date, setDate] = useState<string | null>(initialDraft?.date ?? null)
  const [time, setTime] = useState<string | null>(initialDraft?.time ?? null)
  const [customerName, setCustomerName] = useState(
    initialDraft?.customerName ?? '',
  )
  const [customerEmail, setCustomerEmail] = useState(
    initialDraft?.customerEmail ?? '',
  )
  const [customerPhone, setCustomerPhone] = useState(
    initialDraft?.customerPhone ?? '',
  )
  const [notes, setNotes] = useState(initialDraft?.notes ?? '')
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'paystack'>(
    initialDraft?.paymentMethod ?? 'paystack',
  )
  // Voucher applied at the review step. We hold the full snapshot
  // (id, code, discount in kobo) so the review UI can show "WELCOME20
  // — ₦5,000 off" without re-fetching, and we forward `code` to the
  // initiate API which re-validates server-side before persisting.
  const [voucher, setVoucher] = useState<AppliedVoucherState | null>(
    initialDraft?.voucher ?? null,
  )
  // Recurring-appointment metadata. Captured at the review step and
  // prepended to the booking notes so the salon team can see the
  // cadence without us schema-migrating the bookings table. The
  // free-text "custom" string is only used when recurrence === 'custom'.
  const [recurrence, setRecurrence] = useState<BookingRecurrence>(
    initialDraft?.recurrence ?? 'none',
  )
  const [recurrenceCustom, setRecurrenceCustom] = useState(
    initialDraft?.recurrenceCustom ?? '',
  )

  // Non-blocking notices for the customer — used for both "we
  // resumed your draft" and "a service was removed". Auto-dismisses
  // after a few seconds so it doesn't linger and the wizard stays
  // calm.
  const [resumeNotice, setResumeNotice] = useState<string | null>(
    hadInitialDraft ? 'Picked up where you left off' : null,
  )
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null)

  // Whenever the customer changes which services are in the cart we
  // clear the voucher so they don't see a stale "20% off" pill that
  // was computed against a different subtotal — the voucher input
  // itself also re-probes on subtotal change, but clearing here
  // gives us a clean state for vouchers that no longer satisfy
  // `min_amount` after the change. Guard against the reconcile pass
  // (which also touches `services`) wiping a still-valid voucher
  // when only the price or name changed — we use a ref to remember
  // the previous service-key set so we only nuke the voucher on a
  // real user-driven change.
  const prevServicesKeyRef = useRef<string>(
    services
      .map((s) => `${s.categoryId}::${s.treatmentId}::${s.variantId ?? ''}`)
      .sort()
      .join('|'),
  )
  useEffect(() => {
    const nextKey = services
      .map((s) => `${s.categoryId}::${s.treatmentId}::${s.variantId ?? ''}`)
      .sort()
      .join('|')
    if (nextKey !== prevServicesKeyRef.current) {
      setVoucher(null)
      prevServicesKeyRef.current = nextKey
    }
  }, [services])

  // Reconcile saved selections against the live catalog whenever a
  // fresh catalog payload arrives. This is what makes admin edits
  // "reflect fast" in the booking flow:
  //   - service renamed in admin → name updates in place
  //   - price changed → total updates in place
  //   - service removed → silently dropped + we show a small notice
  // We only run this once the catalog has actually loaded from the
  // network (not on the static fallback) to avoid wiping a draft
  // built against the real catalog just because the page reloaded.
  const reconciledRef = useRef(false)
  useEffect(() => {
    if (reconciledRef.current) return
    if (!catalog || catalog === SERVICES_CATALOG) return
    if (services.length === 0) {
      reconciledRef.current = true
      return
    }
    const { kept, removed, changed } = reconcileServicesWithCatalog(
      services,
      catalog,
    )
    if (changed) {
      setServices(kept)
      // Updating services would also reset the previous-key ref via
      // the effect above — but those changes are catalog-driven, not
      // user-driven, so pre-seed the ref with the new key so the
      // voucher isn't cleared as a side effect.
      prevServicesKeyRef.current = kept
        .map((s) => `${s.categoryId}::${s.treatmentId}::${s.variantId ?? ''}`)
        .sort()
        .join('|')
      if (removed.length > 0) {
        const label =
          removed.length === 1
            ? `${removed[0]} is no longer offered — we removed it from your booking.`
            : `${removed.length} services are no longer offered and were removed.`
        setReconcileNotice(label)
      }
      // If everything we had got removed, fall back to the services
      // step so the customer can re-pick.
      if (kept.length === 0 && step !== 'location') {
        setStep('services')
      }
    }
    reconciledRef.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog])

  // Auto-populate location from user preference and skip the
  // location step entirely when:
  //   1. User just logged in (me changes and we didn't already have locationId)
  //   2. Locations just finished loading
  //   3. There is no saved draft (`hadInitialDraft`) — i.e. this is a
  //      fresh booking flow, not a resumed one where the user already
  //      decided which clinic
  // This provides a frictionless flow for returning customers who
  // set a preferred clinic — they jump straight to picking services,
  // the way big-tech booking flows handle known preferences.
  const preferredAutoAppliedRef = useRef(false)
  useEffect(() => {
    if (preferredAutoAppliedRef.current) return
    if (locationId) return // Already picked (could be from draft or user)
    if (locations.length === 0) return // Locations not loaded yet
    if (!preferredLocationId) return // No preference set

    const preferred = locations.find((l) => l.id === preferredLocationId)
    if (!preferred) return

    setLocationId(preferred.id)
    preferredAutoAppliedRef.current = true

    // If the wizard is sitting on the (now redundant) location step,
    // advance to services. We do this for both fresh flows AND
    // resumed drafts whose saved step is still 'location' — there's
    // no point making a returning customer re-confirm the clinic
    // they've already saved as their preference. Drafts already
    // pointing at a later step (services/datetime/review) are left
    // alone so we don't yank them backwards.
    if (step === 'location') {
      setStep('services')
      setResumeNotice(`Using your preferred branch: ${preferred.name}`)
    }
  }, [locations, preferredLocationId, locationId, step])

  // Validate the persisted locationId once locations load — if the
  // clinic was removed/disabled in admin, drop the selection rather
  // than dead-ending the flow.
  useEffect(() => {
    if (!locationId) return
    if (locations.length === 0) return
    const stillExists = locations.some((l) => l.id === locationId)
    if (!stillExists) {
      setLocationId(null)
      setDate(null)
      setTime(null)
      if (step !== 'location') setStep('location')
      setReconcileNotice(
        'Your saved branch is no longer available — please pick another.',
      )
    }
  }, [locations, locationId, step])

  // Auto-dismiss the resume notice so it doesn't linger on screen.
  useEffect(() => {
    if (!resumeNotice) return
    const t = window.setTimeout(() => setResumeNotice(null), 4000)
    return () => window.clearTimeout(t)
  }, [resumeNotice])
  useEffect(() => {
    if (!reconcileNotice) return
    const t = window.setTimeout(() => setReconcileNotice(null), 6000)
    return () => window.clearTimeout(t)
  }, [reconcileNotice])

  // Persist the draft to localStorage on any meaningful change. The
  // hook itself short-circuits when everything is empty so we don't
  // write garbage. Debounce-free is fine here — the writes are tiny
  // and localStorage is synchronous + cheap.
  useEffect(() => {
    saveBookingDraft({
      step,
      locationId,
      services,
      date,
      time,
      customerName,
      customerEmail,
      customerPhone,
      notes,
      paymentMethod,
      voucher,
      recurrence,
      recurrenceCustom,
    })
  }, [
    step,
    locationId,
    services,
    date,
    time,
    customerName,
    customerEmail,
    customerPhone,
    notes,
    paymentMethod,
    voucher,
    recurrence,
    recurrenceCustom,
  ])

  // Smooth scroll to the top of the wizard card on step change so
  // each step feels like a fresh "screen" on mobile, the way an
  // in-app flow would. Skips on first render so we don't yank the
  // page on initial mount.
  const cardRef = useRef<HTMLDivElement>(null)
  const firstRenderRef = useRef(true)
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false
      return
    }
    const el = cardRef.current
    if (!el) return
    // Honour reduced-motion users by skipping the smooth scroll.
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [step])

  // Hard reset — used by the "Start fresh" affordance on the resume
  // banner so a customer can throw away the saved draft and begin a
  // brand new booking without manually clearing each step.
  const startFresh = () => {
    clearBookingDraft()
    setStep('location')
    setLocationId(null)
    setServices([])
    setDate(null)
    setTime(null)
    setNotes('')
    setVoucher(null)
    setRecurrence('none')
    setRecurrenceCustom('')
    setResumeNotice(null)
    setSubmitError(null)
  }

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // Sign-in modal: opens when /api/bookings/initiate returns 401 so
  // the visitor can authenticate inline without losing their wizard
  // state. Re-submits automatically once they sign in.
  const [showSignIn, setShowSignIn] = useState(false)

  // Pre-fill the contact card from the signed-in user the first time
  // we know who they are. Don't clobber edits the user has already
  // made — they might be booking on someone else's behalf.
  useEffect(() => {
    if (!me) return
    setCustomerName((curr) => curr || `${me.firstName} ${me.lastName}`.trim())
    setCustomerEmail((curr) => curr || me.email)
    setCustomerPhone((curr) => curr || me.phone || '')
  }, [me])

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === locationId) ?? null,
    [locations, locationId],
  )

  // When the customer has a saved clinic preference and we already
  // applied it (or they chose one and want to keep it), drop the
  // Location step from the wizard entirely. They can still change
  // clinic via a "change" chip on the Services step. Surfacing the
  // step is forced back when (a) we couldn't auto-apply a preference
  // (no preference saved, or saved clinic disappeared in admin) or
  // (b) the user explicitly tapped "change" on the chip.
  const [forceLocationStep, setForceLocationStep] = useState(false)
  const STEPS = useMemo(() => {
    const skip =
      !forceLocationStep &&
      Boolean(preferredLocationId) &&
      Boolean(locationId) &&
      locationId === preferredLocationId
    return skip
      ? ALL_STEPS.filter((s) => s.key !== 'location')
      : (ALL_STEPS as unknown as Array<{ key: StepKey; label: string }>)
  }, [forceLocationStep, preferredLocationId, locationId])

  const stepIndex = STEPS.findIndex((s) => s.key === step)

  // Per-step "can the user advance?" check.
  const canAdvance = useMemo(() => {
    switch (step) {
      case 'location':
        return Boolean(locationId)
      case 'services':
        return services.length > 0
      case 'datetime':
        return Boolean(date && time)
      case 'review':
        return Boolean(
          customerName.trim() &&
            /\S+@\S+\.\S+/.test(customerEmail) &&
            customerPhone.trim().length >= 7,
        )
      default:
        return false
    }
  }, [
    step,
    locationId,
    services.length,
    date,
    time,
    customerName,
    customerEmail,
    customerPhone,
  ])

  const goNext = () => {
    if (!canAdvance) return
    const idx = STEPS.findIndex((s) => s.key === step)
    if (idx < STEPS.length - 1) setStep(STEPS[idx + 1].key as StepKey)
  }
  const goBack = () => {
    const idx = STEPS.findIndex((s) => s.key === step)
    if (idx > 0) setStep(STEPS[idx - 1].key as StepKey)
  }

  // Safety: if we just dropped the Location step but the user is
  // somehow still on it, push them to the next step automatically so
  // they don't see a "step 0 of 3" empty state.
  useEffect(() => {
    if (step === 'location' && !STEPS.some((s) => s.key === 'location')) {
      setStep('services')
    }
  }, [STEPS, step])

  // Submit handler — `paymentMethod` decides whether we redirect to
  // Paystack or jump straight to the success page.
  const onSubmit = async () => {
    if (!canAdvance || !locationId || !date || !time) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      // Build the final notes payload. If the customer asked for a
      // recurring cadence we tag the notes with a machine-readable
      // line ("Recurring: weekly") so the salon team can spot the
      // series without us schema-migrating the bookings table.
      const recurrenceTag = (() => {
        if (recurrence === 'none') return ''
        if (recurrence === 'custom') {
          const custom = recurrenceCustom.trim()
          return custom
            ? `Recurring: custom — ${custom}`
            : 'Recurring: custom'
        }
        const labels: Record<Exclude<BookingRecurrence, 'none' | 'custom'>, string> = {
          weekly: 'weekly',
          biweekly: 'bi-weekly',
          monthly: 'monthly',
        }
        return `Recurring: ${labels[recurrence]}`
      })()
      const trimmedNotes = notes.trim()
      const finalNotes =
        recurrenceTag && trimmedNotes
          ? `${recurrenceTag}\n${trimmedNotes}`
          : recurrenceTag || trimmedNotes || null

      const res = await fetch('/api/bookings/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationId,
          appointmentDate: date,
          appointmentTime: time,
          services: services.map((s) => ({
            categoryId: s.categoryId,
            treatmentId: s.treatmentId,
            // Identifies the exact option (1hr / 90min / couple …) so
            // the server bills the variant price and the frontdesk
            // record shows precisely what was booked.
            variantId: s.variantId,
          })),
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim().toLowerCase(),
          customerPhone: customerPhone.trim(),
          notes: finalNotes,
          paymentMethod,
          // We only forward the code — the API re-validates against
          // the live `vouchers` row to compute the canonical discount.
          voucherCode: voucher?.code ?? null,
        }),
      })

      // Auth-required surfaces a sign-in redirect.
      if (res.status === 401) {
        window.location.href = `/signin?next=${encodeURIComponent('/booking')}`
        return
      }

      const json = await res.json()
      if (!res.ok || json.error) {
        setSubmitError(json.error || 'Could not start booking.')
        return
      }
      if (json.status === 'paid' && json.redirect) {
        // Booking successfully created server-side — the draft is no
        // longer useful and would otherwise cause the success
        // landing page or a return visit to re-restore stale state.
        clearBookingDraft()
        window.location.href = json.redirect
        return
      }
      if (json.status === 'redirect' && json.authorizationUrl) {
        // Same here: the booking is persisted on the server, payment
        // is the next step. Clear the draft so we don't restore it
        // after the customer returns from Paystack.
        clearBookingDraft()
        window.location.href = json.authorizationUrl
        return
      }
      setSubmitError('Unexpected response from server. Please try again.')
    } catch (err: any) {
      setSubmitError(err?.message || 'Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    // No `min-h-screen`: the page hugs its content + Footer so phones
    // don't get an empty stretch under the wizard.
    <main className="bg-[#FBF9FC]">
      <Header />

      {/* Intro — editorial title on white, in the site's serif. */}
      <section
        className="border-b border-[#7B2D8E]/10 bg-white"
        aria-labelledby="booking-hero-title"
      >
        <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8 lg:py-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B2D8E]">
            Appointments
          </p>
          <h1
            id="booking-hero-title"
            className="mt-2 font-serif text-[28px] font-semibold leading-tight tracking-tight text-gray-900 text-balance sm:text-4xl"
          >
            Book an appointment
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-gray-600 text-pretty sm:text-[15px]">
            Choose your branch, treatments and time, then confirm and pay
            securely. It takes about two minutes.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-5 sm:py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8 lg:py-10">
        <div className="min-w-0">
        {/* Resume banner — confirms to the customer that we restored
            their progress (so the wizard not being empty isn't
            mysterious) and gives them a one-tap exit to start over.
            Rendered above the card so it doesn't push step content
            around when it auto-dismisses. */}
        {resumeNotice ? (
          <div
            role="status"
            aria-live="polite"
            className="mb-3 flex items-center gap-2 rounded-2xl border border-[#7B2D8E]/15 bg-white px-4 py-2.5 text-[13px] text-[#5A1D6A]"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{resumeNotice}</span>
            <button
              type="button"
              onClick={startFresh}
              className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold text-[#7B2D8E] hover:bg-[#7B2D8E]/10"
            >
              Start fresh
            </button>
            <button
              type="button"
              onClick={() => setResumeNotice(null)}
              aria-label="Dismiss"
              className="shrink-0 rounded-full p-1 text-[#7B2D8E]/70 hover:bg-[#7B2D8E]/10 hover:text-[#7B2D8E]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Reconciliation banner — surfaced when the live catalog
            drops a previously-selected service or a saved clinic
            disappears. Amber-leaning purple keeps it on-brand
            without looking like a hard error. */}
        {reconcileNotice ? (
          <div
            role="status"
            aria-live="polite"
            className="mb-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{reconcileNotice}</span>
            <button
              type="button"
              onClick={() => setReconcileNotice(null)}
              aria-label="Dismiss"
              className="shrink-0 rounded-full p-1 text-amber-700 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Step card — flat; the border separates it from the page. */}
        <div
          ref={cardRef}
          className="scroll-mt-24 rounded-3xl border border-gray-100 bg-white p-4 sm:p-7"
        >
          <WizardProgress
            steps={STEPS as unknown as { key: string; label: string }[]}
            current={stepIndex < 0 ? 0 : stepIndex}
          />

          <header className="mt-6 sm:mt-8">
            <h2 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">
              {STEP_COPY[step].title}
            </h2>
            <p className="mt-1 text-sm text-gray-500">{STEP_COPY[step].hint}</p>
          </header>

          <div className="mt-5 sm:mt-6">
            {step === 'location' ? (
              <LocationStep
                locations={locations}
                loading={locationsLoading}
                selectedId={locationId}
                preferredId={preferredLocationId}
                onSelect={(id) => {
                  setLocationId(id)
                  // Reset downstream state when location changes — slot
                  // grids are per-location so a previously-picked time
                  // is no longer guaranteed to exist.
                  setDate(null)
                  setTime(null)
                }}
              />
            ) : null}

            {step === 'services' ? (
              <>
                {/* When the Location step is hidden because the user
                    has a saved preference, surface the chosen clinic
                    here as a small chip with a "change" affordance,
                    so they can still switch branches without us
                    showing the full step every time. */}
                {selectedLocation &&
                !STEPS.some((s) => s.key === 'location') ? (
                  <div className="mb-4 flex items-center gap-2 rounded-2xl border border-gray-100 bg-[#FBF9FC] px-4 py-2.5 text-[13px] text-gray-700">
                    <span className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full bg-[#7B2D8E]" />
                    <span className="min-w-0 flex-1 truncate">
                      Booking at <strong className="font-semibold text-gray-900">{selectedLocation.name}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setForceLocationStep(true)
                        setStep('location')
                      }}
                      className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold text-[#7B2D8E] hover:bg-[#7B2D8E]/10"
                    >
                      Change
                    </button>
                  </div>
                ) : null}
                <ServicesStep
                  locationId={locationId}
                  selected={services}
                  onChange={(next) => {
                    setServices(next)
                    // Service duration affects which slots are bookable
                    // — wipe time so the next step re-validates.
                    setTime(null)
                  }}
                />
              </>
            ) : null}

            {step === 'datetime' && selectedLocation ? (
              <DateTimeStep
                location={selectedLocation}
                services={services}
                selectedDate={date}
                selectedTime={time}
                onChange={(d, t) => {
                  setDate(d)
                  setTime(t)
                }}
              />
            ) : null}

            {step === 'review' && selectedLocation && date && time ? (
              <ReviewStep
                location={selectedLocation}
                services={services}
                date={date}
                time={time}
                customerName={customerName}
                customerEmail={customerEmail}
                customerPhone={customerPhone}
                notes={notes}
                paymentMethod={paymentMethod}
                voucher={voucher}
                recurrence={recurrence}
                recurrenceCustom={recurrenceCustom}
                onCustomerChange={(field, value) => {
                  if (field === 'name') setCustomerName(value)
                  if (field === 'email') setCustomerEmail(value)
                  if (field === 'phone') setCustomerPhone(value)
                  if (field === 'notes') setNotes(value)
                }}
                onPaymentMethodChange={setPaymentMethod}
                onVoucherChange={setVoucher}
                onRecurrenceChange={setRecurrence}
                onRecurrenceCustomChange={setRecurrenceCustom}
              />
            ) : null}
          </div>

          {submitError ? (
            <div role="alert" className="mt-4 flex items-start gap-2 rounded-2xl bg-red-50 p-3.5 text-[13px] text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          ) : null}

          <div className="mt-6 flex items-center gap-3 border-t border-gray-100 pt-5 sm:mt-8 sm:pt-6">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={goBack}
                disabled={submitting}
                className="inline-flex h-12 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-gray-600 transition-colors hover:text-gray-900 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            ) : null}
            <span className="ml-auto" />
            {step !== 'review' ? (
              <button
                type="button"
                onClick={goNext}
                disabled={!canAdvance}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[#7B2D8E] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] disabled:opacity-40 disabled:hover:bg-[#7B2D8E]"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={!canAdvance || submitting}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[#7B2D8E] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] disabled:opacity-40 disabled:hover:bg-[#7B2D8E]"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {paymentMethod === 'wallet' ? 'Pay with wallet' : 'Pay & confirm'}
                {submitting ? null : <ArrowRight className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        <p className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-[12px] text-gray-500">
          <ShieldCheck className="h-3.5 w-3.5 text-[#7B2D8E]" aria-hidden="true" />
          Your payment is secured by Paystack.
          <span aria-hidden="true">·</span>
          Need help?
          <Link href="/contact" className="font-semibold text-[#7B2D8E] hover:underline">
            Contact us
          </Link>
        </p>
        </div>

        <BookingSummaryPanel
          location={selectedLocation}
          services={services}
          date={date}
          time={time}
        />
      </section>

      <Footer />
    </main>
  )
}

// ---------------------------------------------------------------------------
// Side panel (desktop) — the chosen branch's photo and a live summary
// of the booking so far. Read-only: it never changes wizard state.
// ---------------------------------------------------------------------------
function BookingSummaryPanel({
  location,
  services,
  date,
  time,
}: {
  location: WizardLocation | null
  services: WizardServiceChoice[]
  date: string | null
  time: string | null
}) {
  const totalKobo = services.reduce((sum, s) => sum + s.priceKobo, 0)
  const totalDuration = services.reduce((sum, s) => sum + s.duration, 0)
  const photo = branchPhoto(location?.id, location?.image_url) ?? DEFAULT_BRANCH_PHOTO

  return (
    <aside className="hidden self-start lg:sticky lg:top-24 lg:block" aria-label="Your booking">
      <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white">
        <div className="relative aspect-[4/3] bg-[#F7F2FA]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo}
            alt={location ? `Dermaspace ${location.name}` : 'Dermaspace studio'}
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
        <div className="p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7B2D8E]">
            Your booking
          </p>
          <dl className="mt-3 divide-y divide-gray-100 text-sm">
            <PanelRow label="Branch" value={location?.name} />
            <PanelRow
              label="Date"
              value={date ? `${formatDateLabel(date)}${time ? ` · ${time}` : ''}` : undefined}
            />
            <div className="py-3">
              <dt className="text-[12px] text-gray-500">Treatments</dt>
              {services.length > 0 ? (
                <dd className="mt-1.5 space-y-1.5">
                  {services.map((s) => (
                    <div
                      key={`${s.categoryId}::${s.treatmentId}::${s.variantId ?? ''}`}
                      className="flex items-start justify-between gap-3"
                    >
                      <span className="min-w-0 font-medium text-gray-900">
                        {s.treatmentName}
                        {s.variantLabel ? (
                          <span className="block text-[12px] font-normal text-gray-500">
                            {s.variantLabel}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 tabular-nums text-gray-700">
                        {formatNaira(s.priceKobo)}
                      </span>
                    </div>
                  ))}
                </dd>
              ) : (
                <dd className="mt-0.5 text-gray-400">Not chosen yet</dd>
              )}
            </div>
          </dl>
          {services.length > 0 ? (
            <div className="mt-1 flex items-baseline justify-between border-t border-gray-100 pt-4">
              <span className="text-sm text-gray-500">
                Subtotal · {totalDuration} min
              </span>
              <span className="text-xl font-semibold tracking-tight text-gray-900 tabular-nums">
                {formatNaira(totalKobo)}
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  )
}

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
