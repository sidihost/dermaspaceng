'use client'

import Image from 'next/image'
import { Check } from 'lucide-react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { UserAvatar } from '@/components/shared/user-avatar'
import { SPA_AVATARS } from '@/lib/spa-avatars'
import { cn } from '@/lib/utils'

/**
 * One photo per step, none used twice in the flow. `crop` keeps the face in both
 * the narrow phone frame and the tall desktop one; `zoom` trims the shot below it; `tint` lets the pale lilac show
 * through a white studio backdrop, so the frame's edge is visible on the white page.
 */
export const STEP_PHOTOS = [
  { src: '/images/laser/purple-portrait.jpg', crop: 'object-[50%_0%]', zoom: 'origin-[50%_0%] scale-[1.24]', tint: '' },
  { src: '/images/newsletter-spa-portrait-clean.jpg', crop: 'object-[56%_20%]', zoom: 'origin-[56%_12%] scale-[1.12]', tint: '' },
  { src: '/images/laser/laser-glow-portrait.jpg', crop: 'object-[42%_20%]', zoom: '', tint: 'mix-blend-multiply' },
  { src: '/images/laser/peel-brush.jpg', crop: 'object-[52%_60%]', zoom: '', tint: '' },
] as const

/**
 * The step's photo in an evenly rounded frame. The round badge on it starts as the
 * Dermaspace butterfly and becomes the person's own picture after the photo step.
 */
export function ProfileSetupPhoto({
  step,
  avatarUrl,
  initials,
  sizes,
  className,
  frameClassName,
  badgeClassName,
}: {
  step: number
  avatarUrl: string | null
  initials: string
  sizes: string
  className?: string
  frameClassName?: string
  badgeClassName?: string
}) {
  return (
    <div className={cn('relative', className)} aria-hidden="true">
      <div className={cn('relative h-full w-full overflow-hidden bg-derma-200', frameClassName)}>
        {STEP_PHOTOS.map((photo, index) => (
          <div
            key={photo.src}
            className={cn(
              'absolute inset-0 bg-derma-100 transition-opacity duration-700 ease-out motion-reduce:transition-none',
              index === step ? 'opacity-100' : 'opacity-0',
            )}
          >
            <Image
              src={photo.src}
              alt=""
              fill
              sizes={sizes}
              quality={90}
              fetchPriority={index === 0 ? 'high' : 'low'}
              className={cn('object-cover', photo.crop, photo.zoom, photo.tint)}
            />
          </div>
        ))}
      </div>
      <div
        className={cn(
          'absolute grid place-items-center overflow-hidden rounded-full border-white bg-derma-600 font-bold text-white',
          badgeClassName,
        )}
      >
        {step === 0 ? (
          <BrandButterfly className="h-1/2 w-1/2" />
        ) : (
          <UserAvatar
            avatarUrl={avatarUrl}
            sizePx={256}
            fallback={initials}
            imgClassName="h-full w-full object-cover"
          />
        )}
      </div>
    </div>
  )
}

/** The person's picture in front of a few portraits from the set they can pick from. */
export function PortraitRow({
  gender,
  avatarUrl,
  children,
  onOpen,
}: {
  gender: 'male' | 'female' | null
  avatarUrl: string | null
  children: React.ReactNode
  onOpen: () => void
}) {
  const pool = gender
    ? SPA_AVATARS.filter((a) => a.gender === (gender === 'male' ? 'men' : 'women'))
    : ['f2', 'm1', 'm4', 'f6', 'm7'].flatMap((slug) => SPA_AVATARS.filter((a) => a.slug === slug))
  const shown = pool.filter((a) => a.url !== avatarUrl).slice(0, 4)

  const portrait = (index: number, className: string) => {
    const avatar = shown[index]
    if (!avatar) return null
    return (
      // A second way in for people who tap a face; the labelled buttons do the same.
      <span
        aria-hidden="true"
        onClick={onOpen}
        className={cn(
          'relative block shrink-0 cursor-pointer overflow-hidden rounded-full border-derma-50',
          className,
        )}
        style={{ backgroundColor: avatar.tint }}
      >
        <Image src={avatar.url} alt="" fill sizes="64px" quality={90} className="object-cover" />
      </span>
    )
  }

  return (
    <div className="flex items-center justify-center">
      {portrait(0, 'h-10 w-10 border-2 sm:h-12 sm:w-12')}
      {portrait(1, 'z-[1] -ml-3 h-[52px] w-[52px] border-[3px] sm:h-16 sm:w-16')}
      <div className="relative z-[2] -mx-3 shrink-0">{children}</div>
      {portrait(2, 'z-[1] h-[52px] w-[52px] border-[3px] sm:h-16 sm:w-16')}
      {portrait(3, '-ml-3 h-10 w-10 border-2 sm:h-12 sm:w-12')}
    </div>
  )
}

/** The four steps in one rounded bar that fills in, with no gaps or lines between them. */
export function StepTrail({
  steps,
  current,
}: {
  steps: readonly { key: string; Icon: React.ComponentType<{ className?: string }> }[]
  current: number
}) {
  return (
    <div
      className="relative overflow-hidden rounded-xl bg-derma-100"
      role="progressbar"
      aria-valuenow={current + 1}
      aria-valuemin={1}
      aria-valuemax={steps.length}
      aria-label={`Step ${current + 1} of ${steps.length}`}
    >
      <div
        className="absolute inset-y-0 left-0 rounded-xl bg-[#7B2D8E] transition-[width] duration-500 ease-out motion-reduce:transition-none"
        style={{ width: `${((current + 1) / steps.length) * 100}%` }}
        aria-hidden="true"
      />
      <div className="relative flex h-8 items-center" aria-hidden="true">
        {steps.map(({ key, Icon }, index) => (
          <span
            key={key}
            className={cn(
              'grid flex-1 place-items-center transition-colors duration-500 motion-reduce:transition-none',
              index <= current ? 'text-white' : 'text-derma-500',
            )}
          >
            {index < current ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" />}
          </span>
        ))}
      </div>
    </div>
  )
}
