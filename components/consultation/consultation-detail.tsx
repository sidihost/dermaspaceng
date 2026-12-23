import type { ReactNode } from 'react'
import { CalendarClock } from 'lucide-react'
import { DetailPanel, DetailStage, DetailSteps, type DetailStep } from '@/components/shared/detail-page'
import { formatLagos, type AppointmentWhen } from '@/lib/consultation-when'

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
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
  role,
  showAppointmentLabel = false,
  scheduledAtFallback = false,
}: {
  eyebrow: string
  name: string
  avatar: ReactNode
  status: string
  when: AppointmentWhen | null
  branch: string | null
  role: 'admin' | 'staff' | 'customer'
  showAppointmentLabel?: boolean
  scheduledAtFallback?: boolean
}) {
  const cancelled = status === 'cancelled'
  return (
    <DetailStage
      aside={
        <div className="flex min-w-0 items-center gap-4 border-t border-[#E9D5FF]/25 pt-4 lg:border-0 lg:pl-7 lg:pt-0">
          {/* Calendar leaf: the date is the fact people come here for */}
          <div className={`w-16 shrink-0 overflow-hidden rounded-xl bg-white text-center text-[#5A1D6A] sm:w-[72px] ${cancelled ? 'opacity-60' : ''}`}>
            {when ? (
              <>
                <p className="bg-[#E9D5FF] py-1 text-xs font-semibold">{when.month}</p>
                <p className="py-1.5 text-2xl font-semibold leading-none lining-nums sm:py-2 sm:text-[26px]">{when.day}</p>
              </>
            ) : (
              <span className="flex h-16 items-center justify-center sm:h-[72px]"><CalendarClock className="h-6 w-6" strokeWidth={1.5} aria-hidden /></span>
            )}
          </div>
          <div className="min-w-0">
            {role === 'admin' && when && <p className="mb-0.5 text-xs text-[#E9D5FF]">Scheduled for</p>}
            {showAppointmentLabel && <p className="mb-0.5 text-xs text-[#E9D5FF]">{cancelled ? 'Cancelled' : when ? 'Appointment' : 'Status'}</p>}
            <p className={`text-base sm:text-lg font-semibold leading-snug ${cancelled && when ? 'line-through' : ''}`}>
              {when ? [when.weekday, when.time].filter(Boolean).join(scheduledAtFallback ? ', ' : ' at ') : role === 'customer' ? cancelled ? 'No date was set' : 'Awaiting confirmation' : null}
            </p>
            {branch && <p className="mt-0.5 text-xs sm:text-sm text-[#E9D5FF]">{role === 'admin' && <span className="block text-xs">Preferred branch</span>}{branch}</p>}
          </div>
        </div>
      }
    >
      <p className="text-xs sm:text-sm text-[#E9D5FF] [overflow-wrap:anywhere]">{eyebrow}</p>
      <div className="mt-2.5 flex min-w-0 items-center gap-3.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#E9D5FF]/60 bg-[#5A1D6A] text-sm font-semibold text-white sm:h-14 sm:w-14">
          {avatar}
        </span>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold leading-tight tracking-tight text-balance [overflow-wrap:anywhere]">{name}</h1>
          <p className="mt-1.5 inline-flex rounded-full bg-[#5A1D6A] px-2.5 py-0.5 text-xs font-medium">{status === 'pending' && role === 'customer' ? 'Pending review' : STATUS_LABEL[status] ?? status}</p>
        </div>
      </div>
    </DetailStage>
  )
}

export function consultationSteps(status: string, createdAt: string, when: AppointmentWhen | null, role: 'admin' | 'staff' | 'customer' = 'customer'): DetailStep[] {
  const confirmed = status === 'confirmed' || status === 'completed'
  const slot = when ? [when.long, when.time].filter(Boolean).join(' at ') : null
  const steps: DetailStep[] = [{ label: role === 'customer' ? 'Requested' : 'Submitted', detail: `${role === 'customer' ? 'Submitted ' : ''}${formatLagos(createdAt)}`, state: 'done' }]
  if (status === 'cancelled') {
    return [...steps, { label: 'Cancelled', detail: 'No longer happening', state: 'stopped' }]
  }
  return [
    ...steps,
    { label: 'Confirmed', detail: confirmed ? role === 'admin' && status === 'confirmed' ? 'Slot held for customer' : slot || 'Awaiting confirmation' : 'Awaiting review', state: confirmed ? 'done' : 'waiting' },
    { label: 'Completed', detail: status === 'completed' ? 'Consultation wrapped' : 'After the visit', state: status === 'completed' ? 'done' : 'waiting' },
  ]
}

export function ConsultationProgress({ status, createdAt, when, role, children }: { status: string; createdAt: string; when: AppointmentWhen | null; role: 'admin' | 'staff' | 'customer'; children?: ReactNode }) {
  return (
    <DetailPanel title={role === 'admin' ? 'Current status' : role === 'staff' ? 'Status' : 'Progress'}>
      <DetailSteps label="Consultation progress" steps={consultationSteps(status, createdAt, when, role)} />
      {children && <div className="mt-4 border-t border-gray-100 pt-4">{children}</div>}
    </DetailPanel>
  )
}

/** The customer's own words, with what they want help with. */
export function ConsultationRequest({ title, concerns, note, concernsTitle = 'Skin concerns' }: { title: string; concerns: string[]; note: string | null; concernsTitle?: string }) {
  if (!concerns.length && !note) return null
  return (
    <section className="min-w-0 rounded-2xl bg-[#F3E8F7] p-4 text-[#3D1048] sm:p-5">
      {note && <h2 className="text-sm sm:text-base font-semibold tracking-tight">{title}</h2>}
      {note && (
        <p className="mt-2 whitespace-pre-wrap text-sm sm:text-[15px] leading-relaxed [overflow-wrap:anywhere]">{note}</p>
      )}
      {concerns.length > 0 && (
        <div className={note ? 'mt-4' : ''}><h2 className="text-sm sm:text-base font-semibold tracking-tight">{concernsTitle}</h2><ul aria-label={concernsTitle} className="mt-2.5 flex flex-wrap gap-1.5">
          {concerns.map((concern) => (
            <li key={concern} className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#5A1D6A] first-letter:uppercase">{concern}</li>
          ))}
        </ul></div>
      )}
    </section>
  )
}
