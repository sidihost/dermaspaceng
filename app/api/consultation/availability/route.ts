import { NextRequest, NextResponse } from 'next/server'
import { consultationDateError } from '@/lib/consultation-mode'
import {
  consultationSlots,
  normalizeConsultationLocation,
  isFutureConsultationSlot,
} from '@/lib/consultation-slots'
import { takenConsultationTimes } from '@/lib/consultation-booking'

export async function GET(request: NextRequest) {
  const branch = normalizeConsultationLocation(
    request.nextUrl.searchParams.get('location'),
  )
  const date = request.nextUrl.searchParams.get('date') || ''
  if (!branch || consultationDateError(date))
    return NextResponse.json(
      { error: 'Choose a valid branch and consultation date.' },
      { status: 400 },
    )
  try {
    const taken = await takenConsultationTimes(branch, date)
    // Public contract intentionally contains times only, never rows or identities.
    return NextResponse.json(
      {
        taken,
        available: consultationSlots(date).filter(
          (time) =>
            !taken.includes(time) && isFutureConsultationSlot(date, time),
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch {
    return NextResponse.json(
      { error: 'Could not check available times. Please try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
