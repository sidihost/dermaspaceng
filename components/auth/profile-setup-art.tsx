'use client'

import Image from 'next/image'
import { Check } from 'lucide-react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { UserAvatar } from '@/components/shared/user-avatar'
import { SPA_AVATARS } from '@/lib/spa-avatars'
import { cn } from '@/lib/utils'

/**
 * One photo per step, none used twice in the flow. `crop` keeps the face in both
 * the narrow phone frame and the tall desktop one; `zoom` trims the shot below it.
 */
export const STEP_PHOTOS = [
  { src: '/images/laser/purple-portrait.jpg', crop: 'object-[50%_0%]', zoom: 'origin-[50%_0%] scale-[1.24]' },
  { src: '/images/newsletter-spa-portrait-clean.jpg', crop: 'object-[56%_20%]', zoom: 'origin-[56%_12%] scale-[1.12]' },
  { src: '/images/laser/laser-glow-portrait.jpg', crop: 'object-[42%_20%]', zoom: '' },
  { src: '/images/laser/peel-brush.jpg', crop: 'object-[52%_60%]', zoom: '' },
] as const

/**
 * The step's photo in the wing-shaped frame. The round badge in the cut corner starts
 * as the Dermaspace butterfly and becomes the person's own picture after the photo step.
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
              'absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:transition-none',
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
              className={cn('object-cover', photo.crop, photo.zoom)}
            />
          </div>
        ))}
      </div>
      <div
        className={cn(
          'absolute grid place-items-center overflow-hidden rounded-full border-white bg-derma-600 font-semibold text-white',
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
        <Image src={avatar.url} alt="" fill sizes="112px" quality={90} className="object-cover" />
      </span>
    )
  }

  return (
    <div className="flex items-center justify-center">
      {portrait(0, 'h-14 w-14 border-[3px] max-[359px]:hidden sm:h-[76px] sm:w-[76px] [@media(min-width:1024px)_and_(max-height:820px)]:h-14 [@media(min-width:1024px)_and_(max-height:820px)]:w-14')}
      {portrait(1, 'z-[1] -ml-4 h-[76px] w-[76px] border-4 max-[359px]:ml-0 sm:-ml-5 sm:h-[104px] sm:w-[104px] [@media(min-width:1024px)_and_(max-height:820px)]:h-20 [@media(min-width:1024px)_and_(max-height:820px)]:w-20')}
      <div className="relative z-[2] -mx-5 shrink-0 sm:-mx-6">{children}</div>
      {portrait(2, 'z-[1] h-[76px] w-[76px] border-4 sm:h-[104px] sm:w-[104px] [@media(min-width:1024px)_and_(max-height:820px)]:h-20 [@media(min-width:1024px)_and_(max-height:820px)]:w-20')}
      {portrait(3, '-ml-4 h-14 w-14 border-[3px] max-[359px]:hidden sm:-ml-5 sm:h-[76px] sm:w-[76px] [@media(min-width:1024px)_and_(max-height:820px)]:h-14 [@media(min-width:1024px)_and_(max-height:820px)]:w-14')}
    </div>
  )
}

/** The four steps as wing-shaped markers joined by a line that fills in. */
export function StepTrail({
  steps,
  current,
}: {
  steps: readonly { key: string; Icon: React.ComponentType<{ className?: string }> }[]
  current: number
}) {
  return (
    <div
      className="flex items-center"
      role="progressbar"
      aria-valuenow={current + 1}
      aria-valuemin={1}
      aria-valuemax={steps.length}
      aria-label={`Step ${current + 1} of ${steps.length}`}
    >
      {steps.map(({ key, Icon }, index) => {
        const done = index < current
        const active = index === current
        return (
          <div key={key} className={cn('flex items-center', index > 0 && 'flex-1')} aria-hidden="true">
            {index > 0 ? (
              <span className="mx-2 h-[3px] flex-1 overflow-hidden rounded-full bg-derma-200 sm:mx-3">
                <span
                  className={cn(
                    'block h-full rounded-full bg-derma-600 transition-[width] duration-500 ease-out motion-reduce:transition-none',
                    index <= current ? 'w-full' : 'w-0',
                  )}
                />
              </span>
            ) : null}
            <span
              className={cn(
                'grid place-items-center rounded-[20px_12px_12px_12px] transition-colors duration-500 motion-reduce:transition-none',
                active
                  ? 'h-12 w-12 bg-derma-600 text-white'
                  : done
                    ? 'h-10 w-10 bg-derma-200 text-derma-700'
                    : 'h-10 w-10 border border-derma-200 bg-white text-derma-500',
              )}
            >
              {done ? <Check className="h-[18px] w-[18px]" strokeWidth={3} /> : <Icon className="h-[18px] w-[18px]" />}
            </span>
          </div>
        )
      })}
    </div>
  )
}
