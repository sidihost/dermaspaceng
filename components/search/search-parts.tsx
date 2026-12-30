'use client'

// The pieces the phone search sheet and the /services search have in common.

import type { KeyboardEvent, Ref } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, BookOpen, Clock, Loader2, Search, X } from 'lucide-react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { groupHits, type SearchGroup, type SearchHit } from '@/lib/service-search'
import { SEARCH_LIMIT, type ServiceSearch } from './use-service-search'

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2'

/** Starting points, in the words a visitor would use. */
export const CONCERNS = [
  { label: 'Breakouts', query: 'Breakouts', image: '/images/acne-clarifying-care.jpg', crop: 'object-[45%_50%]' },
  { label: 'Dark marks', query: 'Dark marks', image: '/images/services/treatment-mask.jpg', crop: 'object-[45%_40%]' },
  { label: 'Aching back', query: 'Aching back', image: '/images/deep-massage-spa.jpg', crop: 'object-[70%_60%]' },
  { label: 'Unwanted hair', query: 'Unwanted hair', image: '/images/laser/laser-leg.jpg', crop: 'object-[50%_50%]' },
  { label: 'Event glow', query: 'Glow for an event', image: '/images/laser/laser-glow-portrait.jpg', crop: 'object-[50%_20%]' },
  { label: 'Hands and feet', query: 'Hands and feet', image: '/images/nail-care-hd.jpg', crop: 'object-[50%_45%]' },
] as const

/** Up and down arrows walk from the field through the results. */
export function walkResults(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-search-stop]')]
  const at = stops.indexOf(document.activeElement as HTMLElement)
  if (at === -1) return
  const next = stops[at + (e.key === 'ArrowDown' ? 1 : -1)]
  if (!next) return
  e.preventDefault()
  next.focus()
}

export function SearchField({
  search,
  id,
  describedBy,
  inputRef,
  autoFocus,
  className = '',
}: {
  search: ServiceSearch
  id: string
  describedBy?: string
  inputRef?: Ref<HTMLInputElement>
  autoFocus?: boolean
  className?: string
}) {
  const { query, setQuery, status, remember } = search
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        remember()
        // Puts the phone keyboard away so the answers are in full view.
        if (window.matchMedia('(pointer: coarse)').matches) (document.activeElement as HTMLElement | null)?.blur()
      }}
      className={`flex items-center rounded-full border-2 border-[#D9B8E6] bg-white transition-colors focus-within:border-[#7B2D8E] ${className}`}
    >
      <span className="grid w-12 shrink-0 place-items-center text-[#7B2D8E]" aria-hidden="true">
        {status === 'loading' ? <Loader2 className="size-5 animate-spin" /> : <Search className="size-5" />}
      </span>
      <label htmlFor={id} className="sr-only">
        Search treatments and advice
      </label>
      {/* type="text": browsers add their own clear button to type="search". */}
      <input
        id={id}
        ref={inputRef}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoFocus={autoFocus}
        maxLength={300}
        data-search-stop
        aria-describedby={describedBy}
        placeholder="Try “sore shoulders”"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="h-full min-w-0 flex-1 bg-transparent text-base text-gray-900 outline-none placeholder:text-gray-500"
      />
      {query.length > 0 ? (
        <button
          type="button"
          onClick={(e) => {
            setQuery('')
            e.currentTarget.form?.querySelector('input')?.focus()
          }}
          aria-label="Clear search"
          className="mr-1 grid size-10 shrink-0 place-items-center rounded-full text-gray-600 outline-none hover:bg-[#F6EEF9] hover:text-[#7B2D8E] focus-visible:ring-2 focus-visible:ring-[#7B2D8E]"
        >
          <X className="size-4.5" aria-hidden="true" />
        </button>
      ) : (
        <span className="w-4 shrink-0" />
      )}
    </form>
  )
}

export function RecentSearches({ search }: { search: ServiceSearch }) {
  const { recent, forget, setQuery } = search
  if (recent.length === 0) return null
  return (
    <section aria-label="Recent searches">
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold text-gray-900">Recent</h3>
        <button
          type="button"
          onClick={() => forget()}
          className={`-mr-2 rounded-full px-2 py-1.5 text-[13px] font-medium text-[#7B2D8E] hover:underline ${FOCUS}`}
        >
          Clear all
        </button>
      </div>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {recent.map((q) => (
          <li key={q} className="flex max-w-full items-center rounded-full border border-[#D9B8E6] bg-white">
            <button
              type="button"
              onClick={() => setQuery(q)}
              className={`flex h-9 min-w-0 items-center gap-2 rounded-full pl-3 text-[13px] font-medium text-gray-900 ${FOCUS}`}
            >
              <Clock className="size-3.5 shrink-0 text-[#7B2D8E]" aria-hidden="true" />
              <span className="truncate">{q}</span>
            </button>
            <button
              type="button"
              onClick={() => forget(q)}
              aria-label={`Remove ${q} from recent searches`}
              className={`grid size-9 shrink-0 place-items-center rounded-full text-gray-500 hover:text-[#7B2D8E] ${FOCUS}`}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ConcernChips({ search, className = '' }: { search: ServiceSearch; className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {CONCERNS.map((c) => (
        <li key={c.label}>
          <button
            type="button"
            onClick={() => search.setQuery(c.query)}
            className={`h-10 rounded-full border border-[#D9B8E6] bg-white px-4 text-[13px] font-medium text-[#5A1D6A] transition-colors hover:border-[#7B2D8E] hover:bg-[#7B2D8E] hover:text-white ${FOCUS}`}
          >
            {c.label}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function ConcernPhotos({ search }: { search: ServiceSearch }) {
  return (
    <ul className="grid grid-cols-3 gap-x-2.5 gap-y-3.5">
      {CONCERNS.map((c) => (
        <li key={c.label}>
          <button
            type="button"
            onClick={() => search.setQuery(c.query)}
            className={`group block w-full rounded-2xl text-left ${FOCUS}`}
          >
            <span className="relative block aspect-square overflow-hidden rounded-2xl bg-[#EBDCF2]">
              <Image
                src={c.image}
                alt=""
                fill
                sizes="(max-width: 768px) 33vw, 200px"
                className={`object-cover transition-transform duration-500 motion-safe:group-hover:scale-105 ${c.crop}`}
              />
            </span>
            <span className="mt-1.5 block text-[13px] font-medium leading-tight text-gray-900 group-hover:text-[#7B2D8E]">
              {c.label}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Stands in for the first answers, in the same shape, so nothing jumps. */
function LoadingRows() {
  const bar = 'block rounded-full bg-[#F1E8F5] motion-safe:animate-pulse'
  return (
    <div aria-hidden="true">
      <div className="flex items-center gap-3">
        <span className={`size-12 ${bar}`} />
        <span className={`h-4 w-36 ${bar}`} />
      </div>
      <div className="mt-3 divide-y divide-[#F1E8F5] border-y border-[#F1E8F5]">
        {['w-40', 'w-52', 'w-32', 'w-44'].map((w) => (
          <div key={w} className="flex justify-between gap-6 py-4">
            <span className="space-y-2.5">
              <span className={`h-3.5 ${w} ${bar}`} />
              <span className={`h-3 w-28 ${bar}`} />
            </span>
            <span className={`h-3.5 w-16 ${bar}`} />
          </div>
        ))}
      </div>
    </div>
  )
}

function listWords(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

function TreatmentRow({ hit, onOpen }: { hit: SearchHit; onOpen: () => void }) {
  return (
    <li>
      <Link
        href={hit.url}
        onClick={onOpen}
        data-search-stop
        className="group -mx-2 flex items-start justify-between gap-4 rounded-xl px-2 py-3 outline-none hover:bg-[#FAF6FC] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7B2D8E]"
      >
        <span className="min-w-0">
          <span className="block text-pretty text-[15px] font-semibold leading-snug text-gray-900 group-hover:text-[#7B2D8E]">
            {hit.title}
          </span>
          {(hit.helpsWith.length > 0 || hit.summary) && (
            <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-gray-600">
              {hit.helpsWith.length > 0 ? `For ${listWords(hit.helpsWith)}` : hit.summary}
            </span>
          )}
        </span>
        {(hit.priceFrom || hit.duration) && (
          <span className="shrink-0 text-right">
            {hit.priceFrom && (
              <span className="block text-[15px] font-semibold leading-snug tabular-nums text-[#7B2D8E]">
                <span className="sr-only">from </span>
                {hit.priceFrom}
              </span>
            )}
            {hit.duration && <span className="mt-0.5 block text-[13px] leading-snug text-gray-600">{hit.duration}</span>}
          </span>
        )}
      </Link>
    </li>
  )
}

function ReadingRow({ hit, onOpen }: { hit: SearchHit; onOpen: () => void }) {
  return (
    <li>
      <Link
        href={hit.url}
        onClick={onOpen}
        data-search-stop
        className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-3 outline-none hover:bg-[#FAF6FC] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7B2D8E]"
      >
        <span className="relative grid h-14 w-18 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#F6EEF9] text-[#7B2D8E]">
          {hit.image ? (
            // Covers can come from any host an editor pastes in.
            <Image src={hit.image} alt="" fill unoptimized sizes="72px" className="object-cover" />
          ) : (
            <BookOpen className="size-5" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-gray-900 group-hover:text-[#7B2D8E]">
            {hit.title}
          </span>
          {hit.duration && <span className="mt-0.5 block text-[13px] text-gray-600">{hit.duration}</span>}
        </span>
      </Link>
    </li>
  )
}

function ResultGroup({ group, onOpen }: { group: SearchGroup; onOpen: () => void }) {
  const heading = (
    <>
      <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-[#EBDCF2] text-[#7B2D8E]">
        {group.image ? (
          <Image src={group.image} alt="" fill sizes="96px" referrerPolicy="no-referrer" className="object-cover object-[center_22%]" />
        ) : (
          <BookOpen className="size-5" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-pretty text-[17px] font-bold leading-tight text-gray-900">{group.title}</span>
        {group.tagline && <span className="mt-0.5 block text-[13px] text-gray-600">{group.tagline}</span>}
      </span>
    </>
  )
  return (
    <section aria-label={group.title} className="mb-7 break-inside-avoid last:mb-0">
      <h3>
        {group.url ? (
          <Link
            href={group.url}
            onClick={onOpen}
            data-search-stop
            className={`group flex items-center gap-3 rounded-2xl ${FOCUS}`}
          >
            {heading}
            <span className="flex shrink-0 items-center gap-1 text-[13px] font-medium text-[#7B2D8E] group-hover:underline">
              {group.url === '/booking' ? 'Book' : 'See all'}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </span>
          </Link>
        ) : (
          <span className="flex items-center gap-3">{heading}</span>
        )}
      </h3>
      {group.hits.length > 0 && (
        <ul className="mt-3 divide-y divide-[#F1E8F5] border-y border-[#F1E8F5]">
          {group.hits.map((hit) =>
            hit.kind === 'service' ? (
              <TreatmentRow key={`${hit.url}:${hit.title}`} hit={hit} onOpen={onOpen} />
            ) : (
              <ReadingRow key={`${hit.url}:${hit.title}`} hit={hit} onOpen={onOpen} />
            ),
          )}
        </ul>
      )}
    </section>
  )
}

function Quiet({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center pb-2 pt-6 text-center">
      <span className="grid size-20 place-items-center rounded-full bg-[#F6EEF9] text-[#7B2D8E]">
        <BrandButterfly className="size-10" />
      </span>
      <p className="mt-4 max-w-full text-balance break-words text-[17px] font-bold leading-tight text-gray-900">{title}</p>
      {children}
    </div>
  )
}

/** Loading, answers, nothing found or no connection. Renders nothing before a search. */
export function SearchAnswers({
  search,
  onOpen,
  wide = false,
}: {
  search: ServiceSearch
  /** Called when a visitor follows an answer. */
  onOpen: () => void
  /** Two columns of answers where the screen has room. */
  wide?: boolean
}) {
  const { status, hits, answered, retry } = search
  const groups = groupHits(hits)
  const treatments = hits.filter((h) => h.kind === 'service').length
  const count = treatments || hits.length

  let said = ''
  if (status === 'done') {
    const noun = treatments ? 'treatment' : 'result'
    // A full page of answers may not be all of them, so it is not counted.
    if (hits.length >= SEARCH_LIMIT) said = `Best matches for “${answered}”`
    else if (hits.length > 0) said = `${count} ${noun}${count === 1 ? '' : 's'} for “${answered}”`
  }

  return (
    <div aria-busy={status === 'loading'}>
      <p role="status" className={said ? 'mb-4 truncate text-[13px] text-gray-600' : 'sr-only'}>
        {said || (status === 'loading' ? 'Searching' : '')}
      </p>

      {status === 'loading' && hits.length === 0 && <LoadingRows />}

      {hits.length > 0 && (
        <>
          <div
            className={`transition-opacity ${status === 'loading' ? 'opacity-50' : ''} ${
              wide && groups.length > 1 ? 'md:columns-2 md:gap-12' : ''
            }`}
          >
            {groups.map((g) => (
              <ResultGroup key={g.key} group={g} onOpen={onOpen} />
            ))}
          </div>
          <Link
            href="/consultation"
            onClick={onOpen}
            data-search-stop
            className={`group mt-6 flex items-center justify-between gap-4 rounded-2xl bg-[#F6EEF9] px-4 py-3.5 ${FOCUS}`}
          >
            <span className="text-[13px] leading-snug text-gray-700">
              <span className="block text-[15px] font-semibold text-gray-900">Not sure which to pick?</span>
              Talk it through in a free consultation.
            </span>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#7B2D8E] text-white transition-colors group-hover:bg-[#5A1D6A]">
              <ArrowRight className="size-4" aria-hidden="true" />
            </span>
          </Link>
        </>
      )}

      {status === 'done' && hits.length === 0 && (
        <Quiet title={`Nothing for “${answered}”`}>
          <p className="mt-1.5 text-pretty text-[15px] leading-snug text-gray-600">
            Try a simpler word, or start with one of these.
          </p>
          <ConcernChips search={search} className="mt-5 justify-center" />
          <Link
            href="/consultation"
            onClick={onOpen}
            className={`mt-6 rounded-full py-1 text-[15px] font-semibold text-[#7B2D8E] underline decoration-[#D9B8E6] underline-offset-4 hover:decoration-[#7B2D8E] ${FOCUS}`}
          >
            Ask us in a free consultation
          </Link>
        </Quiet>
      )}

      {status === 'error' && (
        <Quiet title="Search did not load">
          <p role="alert" className="mt-1.5 text-[15px] leading-snug text-gray-600">
            Check your connection, then try again.
          </p>
          <button
            type="button"
            onClick={retry}
            className={`mt-5 h-11 rounded-full bg-[#7B2D8E] px-6 text-[15px] font-semibold text-white hover:bg-[#5A1D6A] ${FOCUS}`}
          >
            Try again
          </button>
        </Quiet>
      )}
    </div>
  )
}
