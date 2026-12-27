'use client'

import { Check, Play, RotateCcw } from 'lucide-react'
import { HandpieceIcon } from '@/components/laser/laser-icons'

const RING = 2 * Math.PI * 20

/** The strip under a laser stage: what to do, how far along it is, and a way to just watch. */
export function StageBar({
  progress,
  done,
  title,
  text,
  onPlay,
  className,
}: {
  /** From 0 to 1. */
  progress: number
  done: boolean
  title: string
  text: string
  onPlay: () => void
  className: string
}) {
  const Action = done ? RotateCcw : Play
  const State = done ? Check : HandpieceIcon
  return (
    <div className={`flex min-h-[68px] items-center gap-3 px-4 py-2 text-white ${className}`}>
      <span className="relative grid size-11 shrink-0 place-items-center" aria-hidden>
        <svg viewBox="0 0 44 44" fill="none" strokeWidth={3} className="absolute inset-0 -rotate-90">
          <circle cx={22} cy={22} r={20} stroke="#fff" strokeOpacity={0.25} />
          {progress > 0 && (
            <circle
              cx={22}
              cy={22}
              r={20}
              stroke="#fff"
              strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - (done ? 1 : progress))}
              className="transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none"
            />
          )}
        </svg>
        <State className="size-5" strokeWidth={1.75} />
      </span>
      <p className="min-w-0 flex-1 text-pretty text-xs leading-snug" role="status">
        <span className="block text-[13px] font-semibold">{title}</span>
        {text}
      </p>
      <button
        type="button"
        onClick={onPlay}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#5A1D6A]"
      >
        <Action className="size-3.5" fill={done ? 'none' : 'currentColor'} aria-hidden />
        {done ? 'Start again' : 'Do it for me'}
      </button>
    </div>
  )
}
