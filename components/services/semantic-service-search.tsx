'use client'

// Search on the /services page, for visitors who know what bothers them but
// not which treatment to book. The phone bottom bar opens the same search in
// components/search/search-sheet.tsx.

import { useId } from 'react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { ConcernChips, RecentSearches, SearchAnswers, SearchField, walkResults } from '@/components/search/search-parts'
import { useServiceSearch } from '@/components/search/use-service-search'

export default function SemanticServiceSearch() {
  const search = useServiceSearch()
  const id = useId()

  return (
    <section aria-labelledby={`${id}-title`} className="bg-white px-4 py-7 md:py-10" onKeyDown={walkResults}>
      <div className="mx-auto max-w-4xl">
        <div className="relative isolate overflow-hidden rounded-3xl bg-[#F6EEF9] px-5 py-7 md:px-10 md:py-10">
          <BrandButterfly className="pointer-events-none absolute -bottom-10 -right-8 -z-10 hidden size-72 text-[#EBDCF2] md:block" />
          <h2
            id={`${id}-title`}
            className="text-balance text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl"
          >
            What can we <span className="font-serif italic text-[#7B2D8E]">help with?</span>
          </h2>
          <p id={`${id}-help`} className="mt-1.5 text-pretty text-[15px] leading-snug text-gray-700">
            Say it your way and we will match you to a treatment.
          </p>
          <SearchField
            search={search}
            id={`${id}-input`}
            describedBy={`${id}-help`}
            className="mt-5 h-14 max-w-xl"
          />
          {search.status === 'idle' && (
            <div className="mt-4 max-w-xl space-y-5">
              <ConcernChips search={search} />
              <RecentSearches search={search} />
            </div>
          )}
        </div>

        {search.status !== 'idle' && (
          <div className="px-1 pt-6 md:px-10 md:pt-8">
            <SearchAnswers search={search} onOpen={search.remember} wide />
          </div>
        )}
      </div>
    </section>
  )
}
