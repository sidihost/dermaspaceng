'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ThumbsUp,
  ThumbsDown,
  Loader2,
  Pencil,
  AlertCircle,
} from 'lucide-react'
import { PetalFlower, PetalRating, RATING_WORDS } from '@/components/support/petal-rating'

/**
 * Post-resolution CSAT card for a support ticket.
 *
 *   1. The rating is the Dermaspace lotus: five petals that open to the
 *      score, with the score in words underneath.
 *   2. "Was this helpful?" and an optional comment follow once a petal is
 *      picked, so the card starts as one easy tap.
 *   3. After sending, the flower stays as a plum thank-you card that can be
 *      edited.
 *
 * Data is owned by `/api/tickets/[ticketId]/review` (GET to hydrate,
 * POST to upsert). The component is self-contained and only needs the
 * ticket id + a fail-soft "isLoaded" callback so the parent can hide
 * its own skeleton when the review state is known.
 */

interface ExistingReview {
  id: number
  rating: number
  was_helpful: boolean | null
  body: string | null
  created_at: string
  updated_at: string
}

interface ReviewResponse {
  review: ExistingReview | null
  canReview: boolean
  ticketStatus: 'open' | 'in_progress' | 'resolved' | 'closed'
}

const HEADLINES: Record<number, string> = {
  0: 'How did we do?',
  1: 'Sorry we missed the mark',
  2: "We'll do better",
  3: 'Thanks for the honest feedback',
  4: 'Glad we could help',
  5: 'Thank you, that means a lot',
}

const SUBHEADS: Record<number, string> = {
  0: 'The better it was, the more it blooms.',
  1: 'Tell us what went wrong and we\u2019ll make it right.',
  2: 'What could we have done differently?',
  3: 'Anything we should know to keep improving?',
  4: 'Anything that would have made this excellent?',
  5: 'Mind sharing what stood out to you?',
}

export function TicketReviewPrompt({
  ticketId,
  status,
}: {
  ticketId: string
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
}) {
  const eligible = status === 'resolved' || status === 'closed'

  const [loading, setLoading] = useState(true)
  const [existing, setExisting] = useState<ExistingReview | null>(null)
  const [editing, setEditing] = useState(false)

  // Form state
  const [rating, setRating] = useState(0)
  const [helpful, setHelpful] = useState<boolean | null>(null)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Hydrate the existing review (if any) on mount. We guard with
  // `eligible` so we don't burn an API call on still-active tickets,
  // which the API would reject anyway.
  useEffect(() => {
    if (!eligible) {
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/tickets/${ticketId}/review`)
        if (!res.ok) return
        const data: ReviewResponse = await res.json()
        if (cancelled) return
        if (data.review) {
          setExisting(data.review)
          setRating(data.review.rating)
          setHelpful(data.review.was_helpful)
          setComment(data.review.body ?? '')
          return
        }
        // Deep-link from the resolved-ticket email: `?rating=N#review`
        // pre-selects the star the customer tapped in the inbox so
        // their first action on the page is already counted. We only
        // honour it when there's no existing review to overwrite, and
        // we scroll the form into view so they aren't hunting for it
        // on a long thread.
        const url = new URL(window.location.href)
        const presetRaw = url.searchParams.get('rating')
        const preset = presetRaw ? Number(presetRaw) : NaN
        if (Number.isInteger(preset) && preset >= 1 && preset <= 5) {
          setRating(preset)
          // Defer the scroll until after the prompt has rendered so
          // we land on the actual card, not its loading skeleton.
          setTimeout(() => {
            document
              .getElementById('review')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }, 50)
        }
      } catch {
        /* fail soft — the prompt simply won't appear */
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ticketId, eligible])

  const headline = HEADLINES[rating] ?? HEADLINES[0]
  const subhead = SUBHEADS[rating] ?? SUBHEADS[0]

  // The "thank you" card the customer sees after submitting (or on
  // page load if they reviewed earlier). Keeps the style consistent
  // with the resolved-status hero so the page reads as one composition.
  const submittedCard = useMemo(() => {
    if (!existing || editing) return null
    return (
      <div
        id="review"
        className="scroll-mt-24 rounded-2xl bg-[#7B2D8E] p-5 text-center text-white"
        data-testid="ticket-review-thanks"
      >
        <PetalFlower value={existing.rating} tone="white" className="mx-auto w-32" />
        <h3 className="mt-3 text-base font-semibold leading-tight">Thank you for telling us</h3>
        <p className="mt-1 text-sm text-[#F1E6F5]">
          You rated this {existing.rating} out of 5, {RATING_WORDS[existing.rating]?.toLowerCase()}.
        </p>
        {existing.body && (
          <p className="mx-auto mt-3 max-w-md whitespace-pre-wrap break-words rounded-xl bg-white px-4 py-3 text-left text-sm leading-relaxed text-gray-800">
            {existing.body}
          </p>
        )}
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mx-auto mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-white"
        >
          <Pencil className="h-3.5 w-3.5" />
          Change my answer
        </button>
      </div>
    )
  }, [existing, editing])

  if (!eligible) return null

  if (loading) {
    return (
      <div className="rounded-2xl bg-[#F7F1FA] p-5 flex items-center justify-center">
        <Loader2 className="w-5 h-5 text-[#7B2D8E] animate-spin" />
      </div>
    )
  }

  if (submittedCard) return submittedCard

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (rating < 1 || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`/api/tickets/${ticketId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          wasHelpful: helpful,
          body: comment.trim() || null,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Could not save your review.')
      }
      const data = (await res.json()) as { review: ExistingReview }
      setExisting(data.review)
      setEditing(false)
    } catch (err: any) {
      setError(err?.message || 'Something went wrong.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      id="review"
      onSubmit={handleSubmit}
      className="rounded-2xl bg-[#F7F1FA] p-5 scroll-mt-24"
      data-testid="ticket-review-prompt"
    >
      <div className="mb-3 text-center">
        <h3 className="text-base font-semibold leading-tight text-gray-900">{headline}</h3>
        <p className="mt-1 text-sm text-gray-600">{subhead}</p>
      </div>

      <div className="mb-4">
        <PetalRating value={rating} onChange={setRating} />
      </div>

      {/* Helpful toggle — appears once a rating is chosen so the card
          eases the customer into committing instead of presenting
          everything at once. Keeps to brand purple so the review
          card reads as one composition instead of a colour mix. */}
      {rating > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-2 border-t border-[#E4D3EC] pt-4">
          <span className="col-span-2 text-center text-sm font-medium text-gray-700">
            Was this helpful?
          </span>
          <button
            type="button"
            onClick={() => setHelpful(helpful === true ? null : true)}
            className={`inline-flex items-center justify-center min-h-11 gap-2 whitespace-nowrap px-2 rounded-xl text-sm font-medium border transition-colors ${
              helpful === true
                ? 'bg-[#7B2D8E] text-white border-[#7B2D8E]'
                : 'bg-white text-gray-700 border-[#E4D3EC] hover:border-[#7B2D8E]'
            }`}
            aria-pressed={helpful === true}
          >
            <ThumbsUp className="w-4 h-4" />
            Yes
          </button>
          <button
            type="button"
            onClick={() => setHelpful(helpful === false ? null : false)}
            className={`inline-flex items-center justify-center min-h-11 gap-2 whitespace-nowrap px-2 rounded-xl text-sm font-medium border transition-colors ${
              helpful === false
                ? 'bg-[#7B2D8E] text-white border-[#7B2D8E]'
                : 'bg-white text-gray-700 border-[#E4D3EC] hover:border-[#7B2D8E]'
            }`}
            aria-pressed={helpful === false}
          >
            <ThumbsDown className="w-4 h-4" />
            Not really
          </button>
        </div>
      )}

      {/* Optional comment — only mounts after a rating exists so the
          card doesn't look like a wall of inputs at first glance. */}
      {rating > 0 && (
        <div className="mb-4">
          <label
            htmlFor="ticket-review-body"
            className="block text-xs font-medium text-gray-700 mb-1.5"
          >
            Anything else? <span className="text-gray-600">(optional)</span>
          </label>
          <textarea
            id="ticket-review-body"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder={
              rating >= 4
                ? 'What did you love about the help you received?'
                : 'What should we have done differently?'
            }
            className="w-full px-4 py-2.5 text-sm rounded-xl border border-[#E4D3EC] focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/30 outline-none transition resize-none bg-white"
          />
        </div>
      )}

      {error && (
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-[#7B2D8E]">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {/* The button arrives with the rating: a greyed-out one before it
          only says "not yet". */}
      {rating > 0 && (
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#7B2D8E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E] disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? 'Sending' : existing ? 'Save my answer' : 'Send to the team'}
        </button>
      )}
      <p className="mt-3 text-center text-xs text-gray-600">Private to the Dermaspace team.</p>
    </form>
  )
}
