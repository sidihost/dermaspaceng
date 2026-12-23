import type { ReactNode } from 'react'
import { CalendarClock } from 'lucide-react'
import { DetailPanel, DetailStage, DetailSteps, type DetailStep } from '@/components/shared/detail-page'
import { formatLagos, type AppointmentWhen } from '@/lib/consultation-when'

const STATUS_LABEL: Record<string, string> = {
  pending: 'Waiting for review',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

/** Who it is for on the left, when and where on the right. Used by all three roles. */
export function ConsultationStage({
  eyebrow,
  name,
  avatar,
  status,
  when,
  branch,
}: {
  eyebrow: string
  name: string
  avatar: ReactNode
  status: string
  when: AppointmentWhen | null
  branch: string | null
}) {
  const cancelled = status === 'cancelled'
  return (
    <DetailStage
      aside={
        <div className="flex min-w-0 items-center gap-5 border-t border-[#E9D5FF]/25 pt-6 lg:border-0 lg:pl-10 lg:pt-0">
          {/* Calendar leaf: the date is the fact people come here for */}
          <div className={`w-[88px] shrink-0 overflow-hidden rounded-2xl bg-white text-center text-[#5A1D6A] lg:w-[104px] ${cancelled ? 'opacity-60' : ''}`}>
            {when ? (
              <>
                <p className="bg-[#E9D5FF] py-1.5 text-sm font-semibold">{when.month}</p>
                <p className="py-2.5 font-serif text-[40px] font-semibold leading-none lining-nums lg:py-3 lg:text-5xl">{when.day}</p>
              </>
            ) : (
              <span className="flex h-[88px] items-center justify-center lg:h-[104px]"><CalendarClock className="h-9 w-9" strokeWidth={1.5} aria-hidden /></span>
            )}
          </div>
          <div className="min-w-0">
            <p className={`text-xl font-semibold leading-snug ${cancelled && when ? 'line-through' : ''}`}>
              {when ? [when.weekday, when.time].filter(Boolean).join(', ') : cancelled ? 'No date was set' : 'Date to be confirmed'}
            </p>
            {branch && <p className="mt-1 text-[#E9D5FF]">{branch}</p>}
          </div>
        </div>
      }
    >
      <p className="text-sm text-[#E9D5FF] [overflow-wrap:anywhere]">{eyebrow}</p>
      <div className="mt-4 flex min-w-0 items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#E9D5FF]/60 bg-[#5A1D6A] text-lg font-semibold text-white lg:h-[76px] lg:w-[76px]">
          {avatar}
        </span>
        <div className="min-w-0">
          <h1 className="font-serif text-[28px] font-semibold leading-[1.12] tracking-tight text-balance [overflow-wrap:anywhere] lg:text-[38px]">{name}</h1>
          <p className="mt-2 inline-flex rounded-full bg-[#5A1D6A] px-3 py-1 text-sm font-medium">{STATUS_LABEL[status] ?? status}</p>
        </div>
      </div>
    </DetailStage>
  )
}

export function consultationSteps(status: string, createdAt: string, when: AppointmentWhen | null): DetailStep[] {
  const confirmed = status === 'confirmed' || status === 'completed'
  const slot = when ? [when.long, when.time].filter(Boolean).join(', ') : null
  const steps: DetailStep[] = [{ label: 'Requested', detail: formatLagos(createdAt), state: 'done' }]
  if (status === 'cancelled') {
    return [...steps, { label: 'Cancelled', detail: 'This consultation will not go ahead', state: 'stopped' }]
  }
  return [
    ...steps,
    { label: 'Confirmed', detail: confirmed ? slot || 'Date to be confirmed' : 'Waiting for review', state: confirmed ? 'done' : 'waiting' },
    { label: 'Completed', detail: status === 'completed' ? 'Consultation finished' : 'After the visit', state: status === 'completed' ? 'done' : 'waiting' },
  ]
}

export function ConsultationProgress({ status, createdAt, when, children }: { status: string; createdAt: string; when: AppointmentWhen | null; children?: ReactNode }) {
  return (
    <DetailPanel title="Progress">
      <DetailSteps label="Consultation progress" steps={consultationSteps(status, createdAt, when)} />
      {children && <div className="mt-6 border-t border-gray-100 pt-5">{children}</div>}
    </DetailPanel>
  )
}

/** The customer's own words, with what they want help with. */
export function ConsultationRequest({ title, concerns, note }: { title: string; concerns: string[]; note: string | null }) {
  if (!concerns.length && !note) return null
  return (
    <section className="min-w-0 rounded-3xl bg-[#F3E8F7] p-6 text-[#3D1048] sm:p-8">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {note && (
        <p className={`mt-4 whitespace-pre-wrap font-serif leading-[1.45] [overflow-wrap:anywhere] ${note.length > 260 ? 'text-lg' : 'text-xl lg:text-2xl'}`}>{note}</p>
      )}
      {concerns.length > 0 && (
        <ul aria-label="Skin concerns" className="mt-5 flex flex-wrap gap-2">
          {concerns.map((concern) => (
            <li key={concern} className="rounded-full bg-white px-4 py-2 text-sm font-medium text-[#5A1D6A] first-letter:uppercase">{concern}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
