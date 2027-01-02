import type { ReactNode } from 'react'
import Image from 'next/image'
import { Check, X } from 'lucide-react'

/** Shared by every tile: a flat box that is unmistakably on or off, with a visible keyboard focus. */
const tile =
  'relative block cursor-pointer rounded-2xl border-2 border-gray-200 bg-white transition-colors hover:border-derma-300 has-[:checked]:border-derma-600 has-[:checked]:bg-derma-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-derma-600'

function Tick({ round = false, className = '' }: { round?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 flex-shrink-0 items-center justify-center border-2 border-gray-300 bg-white text-transparent peer-checked:border-derma-600 peer-checked:bg-derma-600 peer-checked:text-white ${round ? 'rounded-full' : 'rounded-[7px]'} ${className}`}
    >
      <Check className="h-3.5 w-3.5" strokeWidth={3} />
    </span>
  )
}

interface ChoiceProps {
  type: 'radio' | 'checkbox'
  name: string
  label: string
  hint?: string
  checked: boolean
  onChange: () => void
}

/** Text choice, with room for a drawing on the left. */
export function RowChoice({ type, name, label, hint, checked, onChange, picture }: ChoiceProps & { picture?: ReactNode }) {
  return (
    <label className={`${tile} flex min-h-16 items-center gap-3 px-3.5 py-3`}>
      <input type={type} name={name} value={label} checked={checked} onChange={onChange} className="peer sr-only" />
      {picture}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-snug text-gray-900">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] leading-snug text-gray-600">{hint}</span>}
      </span>
      <Tick round={type === 'radio'} />
    </label>
  )
}

/** Picture choice: drawings for treatments, photos for branches. */
export function PhotoChoice({
  type, name, label, hint, checked, onChange, image, position, sizes,
}: ChoiceProps & { image: string; position?: string; sizes: string }) {
  return (
    <label className={`${tile} flex flex-col overflow-hidden`}>
      <input type={type} name={name} value={label} checked={checked} onChange={onChange} className="peer sr-only" />
      <span className="relative block aspect-[3/2] w-full bg-derma-100">
        <Image src={image} alt="" fill sizes={sizes} className="object-cover" style={{ objectPosition: position }} />
      </span>
      <Tick round={type === 'radio'} className="absolute right-2.5 top-2.5" />
      <span className="block px-3 py-2.5">
        <span className="block text-sm font-semibold leading-snug text-gray-900">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-snug text-gray-600">{hint}</span>}
      </span>
    </label>
  )
}

/** Answers saved in the customer's own words, usually through Derma AI. Kept until they remove them. */
export function OwnWords({ items, onRemove }: { items: string[]; onRemove: (item: string) => void }) {
  if (items.length === 0) return null
  return (
    <div className="mt-3">
      <p className="text-[13px] text-gray-600">You also told us</p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item} className="inline-flex min-h-11 max-w-full items-center rounded-xl bg-derma-100 pl-3.5 text-sm font-medium text-derma-800">
            <span className="min-w-0 break-words py-1.5">{item}</span>
            <button
              type="button"
              onClick={() => onRemove(item)}
              aria-label={`Remove ${item}`}
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl hover:bg-derma-200 focus-visible:outline-2 focus-visible:outline-derma-600"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
