'use client'

/**
 * /dashboard/preferences
 *
 * The customer's own answers. Each tap saves by itself, so there is no Save
 * button to miss; a note under the header says when it is stored, or offers
 * another try when it is not.
 */

import { useEffect, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Check, Loader2, TriangleAlert } from 'lucide-react'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import { OwnWords, PhotoChoice, RowChoice } from '@/components/preferences/choices'
import { SkinFace } from '@/components/preferences/skin-face'
import { usePreferenceForm } from '@/components/preferences/use-preference-form'
import { answeredCount, BRANCHES, CONCERNS, SKIN_TYPES, TREATMENTS } from '@/lib/customer-preferences'
import type { SaveStatus } from '@/lib/preference-saver'

const SIGN_IN = '/signin?redirect=/dashboard/preferences'
const others = (saved: string[], options: readonly { value: string }[]) =>
  saved.filter((v) => !options.some((o) => o.value === v))

export default function PreferencesPage() {
  const router = useRouter()
  const { load, status, answers, update, toggle, save, reload } = usePreferenceForm()
  const answered = answeredCount(answers)

  useEffect(() => {
    if (load === 'signed-out') router.replace(SIGN_IN)
  }, [load, router])

  return (
    <>
      <Header />
      {/* On phones the page takes back the strip kept for the chat button; Done sits beside that button instead. */}
      <main className="min-h-[100dvh] bg-white pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-md:-mb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6">
        <div className="mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6 md:pt-8">
          <Link
            href="/dashboard"
            className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm text-gray-600 hover:text-derma-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Link>
          <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-tight text-gray-900 md:text-3xl">
            Your skin and treatments
          </h1>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-gray-600">
            Tell us once and the site remembers. Tap an answer to save it, and change it whenever you like.
          </p>

          {load === 'failed' && (
            <div role="alert" className="mt-6 rounded-2xl border-2 border-derma-300 bg-derma-50 p-5">
              <p className="font-semibold text-derma-950">Your answers did not load</p>
              <p className="mt-1 text-sm text-gray-700">They are still saved. Check your connection and try again.</p>
              <button
                type="button"
                onClick={() => void reload()}
                className="mt-4 min-h-11 rounded-xl bg-derma-600 px-5 text-sm font-semibold text-white hover:bg-derma-800"
              >
                Try again
              </button>
            </div>
          )}

          {(load === 'loading' || load === 'signed-out') && (
            <div role="status" aria-label="Loading your answers" className="mt-8 grid gap-3 md:grid-cols-2">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-2xl bg-gray-100" />
              ))}
            </div>
          )}

          {load === 'ready' && (
            <>
              <div className="mt-5 flex items-center gap-3">
                <div aria-hidden="true" className="flex w-32 gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${i < answered ? 'bg-derma-600' : 'bg-gray-200'}`} />
                  ))}
                </div>
                <p className="text-sm text-gray-600">{answered} of 4 answered</p>
              </div>

              <Section
                title="Skin type"
                use="Fills in your consultation form and helps us pick treatments for you."
                onClear={answers.skinType ? () => update({ skinType: '' }) : undefined}
                extra={
                  <Link href="/consultation" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-derma-600 hover:underline">
                    Not sure? Ask at a consultation
                  </Link>
                }
              >
                <div className="grid gap-2.5 lg:grid-cols-2">
                  {SKIN_TYPES.map((o) => (
                    <RowChoice
                      key={o.value}
                      type="radio"
                      name="skin-type"
                      label={o.value}
                      hint={o.hint}
                      checked={answers.skinType === o.value}
                      onChange={() => update({ skinType: o.value })}
                      picture={<SkinFace type={o.value} className="h-12 w-[42px] flex-shrink-0" />}
                    />
                  ))}
                </div>
                <OwnWords
                  items={others(answers.skinType ? [answers.skinType] : [], SKIN_TYPES)}
                  onRemove={() => update({ skinType: '' })}
                />
              </Section>

              <Section
                title="Skin concerns"
                use="Choose any. Your consultation starts with these, and the blog suggests articles about them."
                onClear={answers.concerns.length ? () => update({ concerns: [] }) : undefined}
              >
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {CONCERNS.map((o) => (
                    <RowChoice
                      key={o.value}
                      type="checkbox"
                      name="concerns"
                      label={o.value}
                      hint={o.hint}
                      checked={answers.concerns.includes(o.value)}
                      onChange={() => toggle('concerns', o.value)}
                    />
                  ))}
                </div>
                <OwnWords items={others(answers.concerns, CONCERNS)} onRemove={(v) => toggle('concerns', v)} />
              </Section>

              <Section
                title="Treatments you enjoy"
                use="Choose any. We pick from these for you, and packages show which ones they include."
                onClear={answers.preferredServices.length ? () => update({ preferredServices: [] }) : undefined}
              >
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {TREATMENTS.map((o) => (
                    <PhotoChoice
                      key={o.value}
                      type="checkbox"
                      name="treatments"
                      label={o.value}
                      image={o.image}
                      sizes="(max-width: 640px) 50vw, 240px"
                      checked={answers.preferredServices.includes(o.value)}
                      onChange={() => toggle('preferredServices', o.value)}
                    />
                  ))}
                </div>
                <OwnWords items={others(answers.preferredServices, TREATMENTS)} onRemove={(v) => toggle('preferredServices', v)} />
              </Section>

              <Section
                title="Your branch"
                use="Already chosen for you when you book. You can still switch for any visit."
                onClear={answers.preferredLocation ? () => update({ preferredLocation: '' }) : undefined}
              >
                <div className="grid grid-cols-2 gap-2.5">
                  {BRANCHES.map((o) => (
                    <PhotoChoice
                      key={o.value}
                      type="radio"
                      name="branch"
                      label={o.value}
                      hint={o.hint}
                      image={o.image}
                      position={o.position}
                      sizes="(max-width: 640px) 50vw, 360px"
                      checked={answers.preferredLocation === o.value}
                      onChange={() => update({ preferredLocation: o.value })}
                    />
                  ))}
                </div>
                <OwnWords
                  items={others(answers.preferredLocation ? [answers.preferredLocation] : [], BRANCHES)}
                  onRemove={() => update({ preferredLocation: '' })}
                />
              </Section>

              <div className="mt-8 border-t border-gray-200 pr-16 pt-6 md:flex md:justify-end xl:pr-0">
                <Link
                  href="/dashboard"
                  className="flex min-h-12 items-center justify-center rounded-xl bg-derma-600 px-8 text-[15px] font-semibold text-white hover:bg-derma-800"
                >
                  {answered > 0 ? 'Done' : 'Skip for now'}
                </Link>
              </div>
            </>
          )}
        </div>
        <SaveStatusNote status={status} onRetry={save} />
      </main>
      <Footer />
    </>
  )
}

function Section({
  title, use, onClear, extra, children,
}: { title: string; use: string; onClear?: () => void; extra?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="mt-8 border-t border-gray-200 pt-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-x-10">
      <legend className="sr-only">{title}</legend>
      <div className="mb-4 md:mb-0">
        <div className="flex min-h-8 items-center justify-between gap-3 md:justify-start">
          <h2 aria-hidden="true" className="text-lg font-semibold text-gray-900">{title}</h2>
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              aria-label={`Clear ${title.toLowerCase()}`}
              className="-my-2 min-h-11 px-2 text-sm font-medium text-derma-600 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-gray-600">{use}</p>
        {extra && <div className="hidden md:block">{extra}</div>}
      </div>
      <div className="min-w-0">
        {children}
        {extra && <div className="md:hidden">{extra}</div>}
      </div>
    </fieldset>
  )
}

/** Under the header, clear of the bottom menu, the chat button and the cookie notice. */
function SaveStatusNote({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const problem = status === 'failed' || status === 'signed-out'
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[104px] z-40 flex justify-center px-4 md:top-36"
    >
      {status !== 'idle' && (
        <div
          className={`pointer-events-auto flex min-h-11 max-w-md items-center gap-2 rounded-xl border-2 px-4 text-sm font-semibold ${
            problem ? 'border-derma-950 bg-derma-950 text-white' : 'border-derma-600 bg-white text-derma-800'
          }`}
        >
          {status === 'saving' && <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Saving</>}
          {status === 'saved' && <><Check className="h-4 w-4" aria-hidden="true" />Saved</>}
          {status === 'failed' && (
            <>
              <TriangleAlert className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
              Not saved yet
              <button type="button" onClick={onRetry} className="min-h-11 pl-2 underline underline-offset-4">Try again</button>
            </>
          )}
          {status === 'signed-out' && (
            <>
              <TriangleAlert className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
              Not saved. You were signed out.
              <Link href={SIGN_IN} className="flex min-h-11 items-center pl-2 underline underline-offset-4">Sign in</Link>
            </>
          )}
        </div>
      )}
    </div>
  )
}
