import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { SkinFace } from '@/components/preferences/skin-face'

/** Shown to signed-in customers who have not answered anything yet. */
export function TellUsCard({ className = '' }: { className?: string }) {
  return (
    <Link
      href="/dashboard/preferences"
      className={`flex items-center gap-4 rounded-2xl bg-derma-100 p-4 text-gray-900 hover:bg-derma-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 ${className}`}
    >
      <SkinFace type="Combination" className="h-14 w-[49px] flex-shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-snug">Get treatments picked for your skin</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-gray-700">Four quick questions about your skin and what you enjoy.</span>
      </span>
      <ArrowRight className="h-5 w-5 flex-shrink-0 text-derma-600" aria-hidden="true" />
    </Link>
  )
}
