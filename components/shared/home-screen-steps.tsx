import { Share, SquarePlus } from 'lucide-react'
import { LogoButterfly } from '@/components/previews/preview-parts'

/** iPhone and iPad only offer web notifications to a site opened from the Home Screen. */
export function HomeScreenSteps() {
  return (
    <ol className="space-y-2 text-left text-[12px] leading-snug text-gray-700">
      <li className="flex items-center gap-2">
        <Share className="size-4 shrink-0 text-[#7B2D8E]" aria-hidden="true" />
        <span>Tap <strong className="font-semibold">Share</strong> in your browser</span>
      </li>
      <li className="flex items-center gap-2">
        <SquarePlus className="size-4 shrink-0 text-[#7B2D8E]" aria-hidden="true" />
        <span>Choose <strong className="font-semibold">Add to Home Screen</strong></span>
      </li>
      <li className="flex items-center gap-2">
        <LogoButterfly className="w-4 shrink-0 text-[#7B2D8E]" />
        <span>Open Dermaspace from there and sign in</span>
      </li>
    </ol>
  )
}
