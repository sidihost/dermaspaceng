'use client'

// ---------------------------------------------------------------------------
// /app/complete-profile — multi-step onboarding wizard.
//
// Replaces the old single-scroll form. Same backend (`POST
// /api/auth/complete-profile`), same validation rules, same redirect
// to `/dashboard` on success. The data is collected one focus area
// at a time so:
//
//   1. Photo     — pick a curated avatar (or skip with a fallback initial)
//   2. About you — name + phone (with country dial code detection)
//   3. Username  — public handle with debounced availability lookup
//   4. Polish    — optional bio + privacy + social links
//
// We intentionally split into a wizard rather than a one-page form
// because:
//   - mobile keyboards eat ~half the viewport, so a long form pushes
//     the CTA off-screen and tanks completion
//   - a single page hides the optional polish fields behind a
//     disclosure that 80% of users never expand; broken into a step
//     of its own they get a fair chance to fill it in
//   - per-step validation lets us surface errors next to the field
//     they belong to instead of stacking them at the bottom
// ---------------------------------------------------------------------------

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { UserAvatar } from '@/components/shared/user-avatar'
import { PortraitRow, ProfileSetupPhoto, StepTrail } from '@/components/auth/profile-setup-art'
import {
  Phone,
  AtSign,
  Camera,
  Check,
  X,
  Loader2,
  Globe,
  Lock,
  Eye,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  LogOut,
  PenLine,
  UserRound,
} from 'lucide-react'

// Same brand wordmark used in the staff & admin consoles, so the
// onboarding flow reads as part of Dermaspace instead of a stripped-down
// fallback shell. Hosted on the project blob storage CDN.
const DERMASPACE_LOGO =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp'

import { AvatarPicker } from '@/components/profile/avatar-picker'
import PageLoader from '@/components/shared/page-loader'
import {
  clearCachedUser,
  clearLocalUserStorageOnly,
  commitAuthenticatedUser,
} from '@/lib/auth-cache'
import { logoutAndRedirect } from '@/lib/logout'
import {
  getDefaultHomeForRole,
  getVisibleEmail,
  shouldRequireProfileCompletion,
} from '@/lib/auth-onboarding'

const COUNTRY_CODES = [
  { code: 'NG', dial: '+234', flag: '🇳🇬', name: 'Nigeria' },
  { code: 'US', dial: '+1', flag: '🇺🇸', name: 'United States' },
  { code: 'GB', dial: '+44', flag: '🇬🇧', name: 'United Kingdom' },
  { code: 'AE', dial: '+971', flag: '🇦🇪', name: 'UAE' },
  { code: 'GH', dial: '+233', flag: '🇬🇭', name: 'Ghana' },
  { code: 'ZA', dial: '+27', flag: '🇿🇦', name: 'South Africa' },
] as const

const STEPS = [
  { key: 'photo', label: 'Photo', Icon: Camera },
  { key: 'about', label: 'About you', Icon: UserRound },
  { key: 'username', label: 'Username', Icon: AtSign },
  { key: 'polish', label: 'Polish', Icon: PenLine },
] as const
type StepKey = (typeof STEPS)[number]['key']

const PRIMARY_BUTTON =
  'ml-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7B2D8E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 disabled:bg-derma-200 disabled:text-derma-700'

const VISIBILITY_CARD =
  'flex items-center gap-1.5 rounded-xl border px-2 py-2 text-left sm:gap-2 sm:px-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600'

const FIELD_LABEL = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-gray-500'

const GROUP_LABEL = 'text-[11px] font-semibold uppercase tracking-wider text-gray-500'

const STEP_TITLE = 'text-base font-bold text-gray-900'

// 16px text on phones stops iPhones zooming the page when a field is tapped.
const FIELD =
  'w-full rounded-xl border border-derma-200 bg-white px-3 text-base sm:text-sm text-gray-900 transition-colors placeholder:text-gray-500 hover:border-derma-300 focus:border-[#7B2D8E] focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20'

// One outline around the country code and the number, so the box never looks split.
const PHONE_FIELD =
  'flex rounded-xl border border-derma-200 bg-white transition-colors hover:border-derma-300 focus-within:border-[#7B2D8E] focus-within:ring-2 focus-within:ring-[#7B2D8E]/20'

interface MeUser {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string | null
  username?: string | null
  xUsername?: string | null
  avatarUrl?: string | null
  gender?: 'male' | 'female' | null
  role?: string | null
  emailIsPlaceholder?: boolean
  profileComplete?: boolean
  hasSocialAuth?: boolean
  needsProfileCompletion?: boolean
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const SOCIAL_PLATFORMS = [
  { key: 'website', label: 'Website', placeholder: 'https://yourdomain.com' },
  { key: 'instagram', label: 'Instagram', placeholder: '@you' },
  { key: 'twitter', label: 'X / Twitter', placeholder: '@you' },
  { key: 'tiktok', label: 'TikTok', placeholder: '@you' },
] as const

export default function CompleteProfilePage() {
  const router = useRouter()
  const [authChecking, setAuthChecking] = useState(true)
  const [user, setUser] = useState<MeUser | null>(null)

  const [step, setStep] = useState<StepKey>('photo')
  const stepIndex = STEPS.findIndex((s) => s.key === step)

  // ---- Form state ------------------------------------------------------
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [showAvatarPicker, setShowAvatarPicker] = useState(false)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const needsEmail = Boolean(user?.emailIsPlaceholder)
  const [country, setCountry] = useState<(typeof COUNTRY_CODES)[number]>(COUNTRY_CODES[0])
  const [showCountry, setShowCountry] = useState(false)

  const [username, setUsername] = useState('')
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null)
  const [usernameMessage, setUsernameMessage] = useState<string | null>(null)
  const [checkingUsername, setCheckingUsername] = useState(false)

  const [bio, setBio] = useState('')
  const [isPublic, setIsPublic] = useState(true)
  const [socials, setSocials] = useState<Record<string, string>>({
    website: '',
    instagram: '',
    twitter: '',
    tiktok: '',
  })

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  // ---- Bootstrap (auth + IP geo for default country) -------------------
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          cache: 'no-store',
        })
        if (res.status === 401) {
          clearCachedUser()
          window.location.replace('/signin')
          return
        }
        if (!res.ok) {
          if (!cancelled) setAuthChecking(false)
          return
        }
        const data = await res.json()
        if (cancelled) return
        if (!data?.user) {
          clearCachedUser()
          window.location.replace('/signin')
          return
        }
        const u: MeUser = data.user
        const stillNeedsCompletion =
          typeof u.needsProfileCompletion === 'boolean'
            ? u.needsProfileCompletion
            : shouldRequireProfileCompletion({
                role: u.role,
                profileComplete: u.profileComplete,
                hasSocialAuth: u.hasSocialAuth,
                email: u.email,
              })
        if (!stillNeedsCompletion) {
          window.location.replace(getDefaultHomeForRole(u.role))
          return
        }
        setUser(u)
        setFirstName(u.firstName || '')
        setLastName(u.lastName || '')
        setPhone(u.phone || '')
        setUsername(u.username || '')
        setAvatarUrl(u.avatarUrl || null)
        setAuthChecking(false)
      } catch {
        if (!cancelled) setAuthChecking(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [router])

  useEffect(() => {
    if (authChecking) return
    ;(async () => {
      try {
        const res = await fetch('https://ipapi.co/json/')
        const data = await res.json()
        const detected = COUNTRY_CODES.find((c) => c.code === data.country_code)
        if (detected) setCountry(detected)
      } catch {
        // best-effort — keep the default
      }
    })()
  }, [authChecking])

  // ---- Username availability (debounced) -------------------------------
  useEffect(() => {
    if (username.length === 0) {
      setUsernameAvailable(null)
      setUsernameMessage(null)
      return
    }
    if (username.length < 3) {
      setUsernameAvailable(null)
      setUsernameMessage('Username must be at least 3 characters')
      return
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      setUsernameAvailable(false)
      setUsernameMessage('Letters, numbers and underscores only')
      return
    }
    setUsernameMessage(null)
    const id = setTimeout(async () => {
      setCheckingUsername(true)
      try {
        const res = await fetch(
          `/api/user/username?username=${encodeURIComponent(username)}`,
        )
        const data = await res.json()
        setUsernameAvailable(!!data.available)
        if (data.available) {
          setUsernameMessage(`@${username} is yours.`)
        } else {
          setUsernameMessage(data.error || `@${username} is taken.`)
        }
      } catch {
        setUsernameMessage('Could not verify, try again.')
      } finally {
        setCheckingUsername(false)
      }
    }, 400)
    return () => clearTimeout(id)
  }, [username])

  // ---- Per-step gates --------------------------------------------------
  const canAdvance = useMemo(() => {
    switch (step) {
      case 'photo':
        // Photo is optional — we'll fall back to initials. Always allow advance.
        return true
      case 'about':
        return Boolean(
          firstName.trim() &&
            lastName.trim() &&
            phone.replace(/\D/g, '').length >= 7 &&
            (!needsEmail || EMAIL_PATTERN.test(newEmail.trim())),
        )
      case 'username':
        // The user must pick a username — same rule as the legacy form.
        return Boolean(username && usernameAvailable === true)
      case 'polish':
        // Always allow submit; polish fields are all optional.
        return true
      default:
        return false
    }
  }, [step, firstName, lastName, phone, username, usernameAvailable, needsEmail, newEmail])

  const goNext = () => {
    if (!canAdvance) return
    if (stepIndex < STEPS.length - 1) {
      const nextIndex = stepIndex + 1
      setStep(STEPS[nextIndex].key)
      // Persist the highest reached step so the admin console can see
      // where the user paused if they bail before submitting. Fire and
      // forget — a network blip here must not block the wizard.
      void fetch('/api/auth/signup-progress', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        // We just FINISHED step `stepIndex` (0-indexed photo=0, about=1,
        // username=2, polish=3). Add 1 to convert to the human-facing
        // 1..4 contract the API expects.
        body: JSON.stringify({ step: stepIndex + 1 }),
      }).catch(() => {})
    }
  }
  const goBack = () => {
    if (stepIndex > 0) setStep(STEPS[stepIndex - 1].key)
  }

  // Each step starts at its heading, wherever the last one was left scrolled.
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [step])

  // ---- Submit ----------------------------------------------------------
  const handleSubmit = async () => {
    if (submitting) return
    setSubmitting(true)
    setSubmitError('')
    let navigating = false
    try {
      const fullPhone = phone ? `${country.dial}${phone.replace(/^0+/, '').replace(/\D/g, '')}` : ''
      const res = await fetch('/api/auth/complete-profile', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: fullPhone,
          email: needsEmail ? newEmail.trim() : undefined,
          username: username.trim(),
          avatarUrl: avatarUrl || user?.avatarUrl || null,
          bio: bio.trim() || undefined,
          isPublic,
          ...socials,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setSubmitError(data.error || 'Could not save your profile.')
        // If the username turned out to be reserved/taken under our
        // feet, jump back to the username step so the user can fix it.
        if (typeof data.error === 'string' && data.error.toLowerCase().includes('username')) {
          setStep('username')
          setUsernameAvailable(false)
          setUsernameMessage(data.error)
        } else if (typeof data.error === 'string' && data.error.toLowerCase().includes('email')) {
          setStep('about')
        }
        return
      }
      if (data?.user) {
        commitAuthenticatedUser(data.user)
      } else {
        clearLocalUserStorageOnly()
      }
      navigating = true
      window.location.replace('/dashboard')
    } catch {
      setSubmitError('Network error. Please try again.')
    } finally {
      if (!navigating) {
        setSubmitting(false)
      }
    }
  }

  if (authChecking) return <PageLoader />

  const initials = `${(firstName[0] || user?.firstName?.[0] || '?').toUpperCase()}${(lastName[0] || user?.lastName?.[0] || '').toUpperCase()}`

  const visibleEmail = getVisibleEmail(user)
  const cleanXHandle = (user?.xUsername || '').trim().replace(/^@+/, '')

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,38fr)_minmax(0,62fr)]">
      {/* Desktop: the step's photo keeps the left side while the form scrolls. */}
      <aside className="hidden lg:block">
        <div className="sticky top-0 h-screen p-5 pr-0">
          <ProfileSetupPhoto
            step={stepIndex}
            avatarUrl={avatarUrl}
            initials={initials}
            sizes="(min-width: 1024px) 56vw, 1px"
            className="h-full"
            frameClassName="rounded-3xl"
            badgeClassName="bottom-5 left-5 h-20 w-20 border-4 text-2xl"
          />
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        {/* Slim header — no full Header to keep onboarding focused */}
        <header className="sticky top-0 z-10 bg-white">
          <div className="mx-auto flex max-w-xl items-center justify-between px-5 py-3.5">
            <Link href="/" aria-label="Dermaspace home" className="flex items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={DERMASPACE_LOGO || "/placeholder.svg"}
                alt="Dermaspace"
                className="h-7 w-auto"
              />
            </Link>
            <button
              type="button"
              onClick={() => logoutAndRedirect('/')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-derma-50 px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-derma-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600"
            >
              <LogOut className="h-3.5 w-3.5 text-[#7B2D8E]" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </header>

        <section className="mx-auto w-full max-w-xl px-5 pb-10 pt-4 sm:pt-6">
          <div className="flex items-stretch gap-4 sm:gap-6">
            <div className="min-w-0 flex-1 self-center">
              {/* Step counter — gives the user a clear sense of progress
                  before they even read the heading. */}
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7B2D8E]">
                Step {stepIndex + 1} of {STEPS.length}
              </p>
              <h1 className="mt-1.5 text-balance text-[20px] font-bold leading-tight tracking-tight text-gray-900 sm:text-2xl">
                Let&apos;s finish setting up your account
              </h1>
              <p className="mt-1 text-pretty text-[13px] leading-relaxed text-gray-600">
                A few quick details so we can take care of you the right way.
              </p>
            </div>
            <ProfileSetupPhoto
              step={stepIndex}
              avatarUrl={avatarUrl}
              initials={initials}
              sizes="(min-width: 1024px) 1px, 132px"
              className="w-[112px] shrink-0 sm:w-[132px] lg:hidden"
              frameClassName="min-h-[144px] rounded-2xl sm:min-h-[156px]"
              badgeClassName="bottom-2 left-2 h-10 w-10 border-2 text-xs"
            />
          </div>

          <div className="mt-5">
            <StepTrail steps={STEPS} current={stepIndex} />
          </div>

          <div className="mt-4 rounded-3xl bg-derma-50 p-5 sm:mt-5 sm:p-6">
            <div
              key={step}
              className="transition-[opacity,translate] duration-500 ease-out starting:translate-y-3 starting:opacity-0 motion-reduce:transition-none"
            >
              {step === 'photo' ? (
                <PhotoStep
                  avatarUrl={avatarUrl}
                  initials={initials}
                  gender={user?.gender ?? null}
                  onOpenPicker={() => setShowAvatarPicker(true)}
                  onClear={() => setAvatarUrl(null)}
                />
              ) : null}

              {step === 'about' ? (
                <AboutStep
                  firstName={firstName}
                  lastName={lastName}
                  phone={phone}
                  country={country}
                  showCountry={showCountry}
                  email={needsEmail ? '' : visibleEmail}
                  xHandle={cleanXHandle}
                  needsEmail={needsEmail}
                  newEmail={newEmail}
                  onNewEmail={setNewEmail}
                  onFirstName={setFirstName}
                  onLastName={setLastName}
                  onPhone={(v) => setPhone(v.replace(/[^\d]/g, ''))}
                  onCountry={setCountry}
                  onToggleCountry={() => setShowCountry((v) => !v)}
                />
              ) : null}

              {step === 'username' ? (
                <UsernameStep
                  username={username}
                  available={usernameAvailable}
                  message={usernameMessage}
                  checking={checkingUsername}
                  onChange={(v) => setUsername(v.replace(/[^a-zA-Z0-9_]/g, ''))}
                />
              ) : null}

              {step === 'polish' ? (
                <PolishStep
                  bio={bio}
                  isPublic={isPublic}
                  socials={socials}
                  onBio={setBio}
                  onPublic={setIsPublic}
                  onSocial={(k, v) => setSocials((prev) => ({ ...prev, [k]: v }))}
                />
              ) : null}
            </div>

            {submitError ? (
              <p role="alert" className="mt-3 rounded-xl bg-derma-200 px-3 py-2 text-[12px] font-semibold text-derma-950">
                {submitError}
              </p>
            ) : null}

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={goBack}
                disabled={stepIndex === 0 || submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-derma-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 disabled:bg-white/60 disabled:text-gray-400"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              {step !== 'polish' ? (
                <button type="button" onClick={goNext} disabled={!canAdvance} className={PRIMARY_BUTTON}>
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!canAdvance || submitting}
                  className={PRIMARY_BUTTON}
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Finish
                </button>
              )}
            </div>
          </div>

          <p className="mt-4 text-center text-[12px] leading-relaxed text-gray-500">
            You can change any of this later from your profile settings.
          </p>
        </section>
      </div>

      <AvatarPicker
        open={showAvatarPicker}
        onClose={() => setShowAvatarPicker(false)}
        currentUrl={avatarUrl}
        initials={initials || '?'}
        gender={user?.gender ?? null}
        onSelect={async (url) => {
          setAvatarUrl(url)
          setShowAvatarPicker(false)
        }}
      />
    </main>
  )
}

// ---------------------------------------------------------------------------
// Sub-components — defined inline because they only render here and
// keeping them local makes the wizard easier to refactor than splitting
// every step into its own file.
// ---------------------------------------------------------------------------

function PhotoStep({
  avatarUrl,
  initials,
  gender,
  onOpenPicker,
  onClear,
}: {
  avatarUrl: string | null
  initials: string
  gender: 'male' | 'female' | null
  onOpenPicker: () => void
  onClear: () => void
}) {
  return (
    <div className="text-center">
      <h2 className={`${STEP_TITLE} tracking-tight`}>
        Add a profile photo
      </h2>
      <p className="mx-auto mt-1 max-w-[280px] text-[12px] leading-relaxed text-gray-500">
        Pick from our curated set — or skip and we&apos;ll show your initials.
      </p>

      <div className="mt-4">
        <PortraitRow gender={gender} avatarUrl={avatarUrl} onOpen={onOpenPicker}>
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-derma-200 text-2xl font-bold text-[#7B2D8E] sm:h-24 sm:w-24 sm:text-3xl">
            <UserAvatar
              avatarUrl={avatarUrl}
              sizePx={320}
              fallback={initials}
              imgClassName="h-full w-full rounded-full object-cover"
            />
          </div>

          {/* Tap-to-edit camera badge — small affordance pinned to the
              avatar so it's discoverable even before reading the buttons. */}
          <button
            type="button"
            onClick={onOpenPicker}
            aria-label={avatarUrl ? 'Change photo' : 'Choose photo'}
            className="absolute -bottom-1 -right-1 inline-flex h-9 w-9 items-center justify-center rounded-full border-4 border-derma-50 bg-[#7B2D8E] text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
          </button>
        </PortraitRow>
      </div>

      <div className="mt-5 flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenPicker}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#7B2D8E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 sm:w-auto sm:min-w-[200px]"
        >
          <Camera className="h-4 w-4" />
          {avatarUrl ? 'Change photo' : 'Choose photo'}
        </button>
        {avatarUrl ? (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium text-gray-500 transition-colors hover:text-gray-700 focus-visible:outline-2 focus-visible:outline-derma-600"
          >
            <X className="h-3.5 w-3.5" />
            Use initials instead
          </button>
        ) : null}
      </div>
    </div>
  )
}

function AboutStep({
  firstName,
  lastName,
  phone,
  country,
  showCountry,
  email,
  xHandle,
  needsEmail,
  newEmail,
  onNewEmail,
  onFirstName,
  onLastName,
  onPhone,
  onCountry,
  onToggleCountry,
}: {
  firstName: string
  lastName: string
  phone: string
  country: (typeof COUNTRY_CODES)[number]
  showCountry: boolean
  email: string
  xHandle: string
  needsEmail: boolean
  newEmail: string
  onNewEmail: (v: string) => void
  onFirstName: (v: string) => void
  onLastName: (v: string) => void
  onPhone: (v: string) => void
  onCountry: (c: (typeof COUNTRY_CODES)[number]) => void
  onToggleCountry: () => void
}) {
  return (
    <div>
      <h2 className={STEP_TITLE}>About you</h2>
      <p className="mt-1 text-[12px] text-gray-500">
        We use this to address you in confirmations and reminders.
      </p>

      <div className="mt-3 space-y-2.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Field label="First name">
            <input
              type="text"
              value={firstName}
              onChange={(e) => onFirstName(e.target.value)}
              className={`${FIELD} h-[38px]`}
              autoComplete="given-name"
            />
          </Field>
          <Field label="Last name">
            <input
              type="text"
              value={lastName}
              onChange={(e) => onLastName(e.target.value)}
              className={`${FIELD} h-[38px]`}
              autoComplete="family-name"
            />
          </Field>
        </div>

        {needsEmail ? (
          <Field label="Email">
            <input
              type="email"
              inputMode="email"
              value={newEmail}
              onChange={(e) => onNewEmail(e.target.value)}
              placeholder="you@example.com"
              className={`${FIELD} h-[38px]`}
              autoComplete="email"
              required
            />
            <p className="mt-1 text-[11px] text-gray-500">
              X doesn&apos;t share your email, so we need it for booking confirmations.
            </p>
          </Field>
        ) : null}

        <div>
          {/* Not a <Field>: a wrapping label would hand its taps to the country button. */}
          <label htmlFor="profile-phone" className={FIELD_LABEL}>
            Phone
          </label>
          <div className={PHONE_FIELD}>
            <button
              type="button"
              onClick={onToggleCountry}
              aria-expanded={showCountry}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl pl-3 pr-1.5 text-base sm:text-sm font-medium text-gray-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-derma-600"
            >
              <span aria-hidden="true">{country.flag}</span>
              <span>{country.dial}</span>
              <ChevronDown className={`h-3.5 w-3.5 text-derma-600 transition-transform ${showCountry ? 'rotate-180' : ''}`} />
            </button>
            <input
              id="profile-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => onPhone(e.target.value)}
              placeholder="8012345678"
              className="h-9 w-full min-w-0 rounded-xl bg-transparent pl-1.5 pr-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none"
              autoComplete="tel"
            />
          </div>
          {showCountry ? (
            <ul className="mt-2 max-h-48 overflow-auto rounded-xl border border-derma-200 bg-white p-1 text-sm">
              {COUNTRY_CODES.map((c) => (
                <li key={c.code}>
                  <button
                    type="button"
                    onClick={() => {
                      onCountry(c)
                      onToggleCountry()
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-derma-50 ${c.code === country.code ? 'bg-derma-100 font-medium text-derma-900' : ''}`}
                  >
                    <span aria-hidden="true">{c.flag}</span>
                    <span className="flex-1">{c.name}</span>
                    <span className="text-gray-500">{c.dial}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {email ? (
          <p className="text-[11px] text-gray-500">
            Signed in as <span className="break-all font-medium text-gray-700">{email}</span>
          </p>
        ) : xHandle ? (
          <p className="text-[11px] text-gray-500">
            Signed in with X <span className="font-medium text-gray-700">(@{xHandle})</span>
          </p>
        ) : null}
      </div>
    </div>
  )
}

function UsernameStep({
  username,
  available,
  message,
  checking,
  onChange,
}: {
  username: string
  available: boolean | null
  message: string | null
  checking: boolean
  onChange: (v: string) => void
}) {
  return (
    <div>
      <h2 className={STEP_TITLE}>Pick your username</h2>
      <p className="mt-1 text-[12px] text-gray-500">
        Your public profile lives at{' '}
        <span className="inline-block max-w-full break-all font-mono text-gray-700">dermaspaceng.com/{username || 'username'}</span>
      </p>

      <div className="mt-3">
        <Field label="Username">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7B2D8E]">
              <AtSign className="h-4 w-4" />
            </span>
            <input
              type="text"
              value={username}
              onChange={(e) => onChange(e.target.value)}
              placeholder="yourhandle"
              className={`${FIELD} h-[38px] pl-9 pr-9`}
              autoComplete="username"
              maxLength={30}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              {checking ? (
                <Loader2 className="h-4 w-4 animate-spin text-derma-500" />
              ) : available === true ? (
                // Brand purple instead of green so the success cue stays
                // on-palette with the rest of Dermaspace. Stroke bumped
                // and a solid purple chip backs the icon so it still
                // reads as an unambiguous "yes this is yours" signal.
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#7B2D8E]">
                  <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
                </span>
              ) : available === false ? (
                <X className="h-4 w-4 text-derma-700" />
              ) : null}
            </span>
          </div>
        </Field>
        {message ? (
          <p
            className={[
              'mt-1.5 text-[12px]',
              // Match the icon's brand-purple "available" treatment so the
              // text reinforces the same on-palette signal rather than
              // jumping to a generic green that doesn't appear anywhere
              // else in the wizard.
              available === true
                ? 'font-medium text-[#7B2D8E]'
                : available === false
                ? 'text-derma-950 font-semibold'
                : 'text-gray-500',
            ].join(' ')}
          >
            {message}
          </p>
        ) : (
          <p className="mt-1.5 text-[12px] text-gray-500">
            Letters, numbers and underscores. 3–30 characters.
          </p>
        )}
      </div>
    </div>
  )
}

function PolishStep({
  bio,
  isPublic,
  socials,
  onBio,
  onPublic,
  onSocial,
}: {
  bio: string
  isPublic: boolean
  socials: Record<string, string>
  onBio: (v: string) => void
  onPublic: (v: boolean) => void
  onSocial: (key: string, value: string) => void
}) {
  return (
    <div>
      <h2 className={STEP_TITLE}>Polish your profile</h2>
      <p className="mt-1 text-[12px] text-gray-500">
        All optional — skip and you can come back to this later.
      </p>

      <div className="mt-3 space-y-2.5">
        <Field label="Bio">
          <textarea
            rows={2}
            value={bio}
            onChange={(e) => onBio(e.target.value.slice(0, 500))}
            placeholder="A line or two about you, your skin goals, anything we should know."
            className={`${FIELD} resize-none py-2`}
          />
          <p className="mt-0.5 text-right text-[10px] text-gray-400">{bio.length}/500</p>
        </Field>

        <div>
          <p className={GROUP_LABEL}>
            Profile visibility
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onPublic(true)}
              aria-pressed={isPublic}
              className={[
                VISIBILITY_CARD,
                isPublic ? 'border-[#7B2D8E] bg-white' : 'border-transparent bg-white hover:border-derma-300',
              ].join(' ')}
            >
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg sm:h-7 sm:w-7 ${isPublic ? 'bg-[#7B2D8E] text-white' : 'bg-derma-100 text-[#7B2D8E]'}`}>
                <Globe className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-gray-900 leading-tight">Public</p>
                <p className="text-[11px] text-gray-500 leading-tight mt-0.5">Anyone can view</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onPublic(false)}
              aria-pressed={!isPublic}
              className={[
                VISIBILITY_CARD,
                !isPublic ? 'border-[#7B2D8E] bg-white' : 'border-transparent bg-white hover:border-derma-300',
              ].join(' ')}
            >
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg sm:h-7 sm:w-7 ${!isPublic ? 'bg-[#7B2D8E] text-white' : 'bg-derma-100 text-[#7B2D8E]'}`}>
                <Lock className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-gray-900 leading-tight">Private</p>
                <p className="text-[11px] text-gray-500 leading-tight mt-0.5">Only you see it</p>
              </div>
            </button>
          </div>
        </div>

        <div>
          <p className={GROUP_LABEL}>
            Social links
          </p>
          <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SOCIAL_PLATFORMS.map((p) => (
              <Field key={p.key} label={p.label}>
                <input
                  type="text"
                  value={socials[p.key] || ''}
                  onChange={(e) => onSocial(p.key, e.target.value)}
                  placeholder={p.placeholder}
                  className={`${FIELD} h-[38px]`}
                />
              </Field>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={FIELD_LABEL}>
        {label}
      </span>
      {children}
    </label>
  )
}
