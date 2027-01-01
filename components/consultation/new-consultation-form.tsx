'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { consultationSlots, consultationTimeLabel } from '@/lib/consultation-slots'

const branches = [
  { value: 'vi', label: 'Victoria Island' },
  { value: 'ikoyi', label: 'Ikoyi' },
] as const
const customerFields = [
  ['firstName', 'First name', 'text'],
  ['lastName', 'Last name', 'text'],
  ['email', 'Customer email', 'email'],
  ['phone', 'Customer phone', 'tel'],
] as const
const section = 'space-y-4 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5'
const option = (selected: boolean) =>
  `h-11 rounded-lg border text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 ${
    selected
      ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
      : 'border-gray-200 bg-white text-gray-700 enabled:hover:border-[#7B2D8E] enabled:hover:text-[#7B2D8E]'
  }`
const lagosToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10)

/** Full-page manual booking, shared by admin and staff. Customer details always
 * belong to the customer, never to the person making the booking. */
export function NewConsultationForm({ basePath }: { basePath: string }) {
  const router = useRouter()
  const [location, setLocation] = useState<string>('vi')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [available, setAvailable] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [bookingError, setBookingError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    setTime('')
    setAvailable([])
    setError('')
    setLoading(false)
    // Closed days have no slots, so there is nothing to check.
    if (!date || !consultationSlots(date).length) return
    const controller = new AbortController()
    setLoading(true)
    fetch(`/api/consultation/availability?location=${location}&date=${date}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        setAvailable(data.available)
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(err.message || 'Could not check times.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [location, date, refresh])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setSaving(true)
    setBookingError('')
    try {
      const response = await fetch('/api/admin/consultations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, location, date, time }),
      })
      const data = await response.json()
      if (!response.ok) {
        if (response.status === 409) setRefresh((v) => v + 1)
        throw new Error(data.error || 'Could not book the consultation.')
      }
      // Stay disabled while the new consultation opens, so it cannot be sent twice.
      router.push(`${basePath}/${data.consultationId}`)
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Please try again.')
      setSaving(false)
    }
  }

  const slots = date ? consultationSlots(date) : []
  const timeHint = !date
    ? 'Choose a date to see the times.'
    : !slots.length
      ? 'No consultations that day. Choose a Wednesday to Saturday.'
      : loading
        ? 'Checking times…'
        : available.length
          ? 'Lagos time. Crossed-out times are taken or have passed.'
          : 'No times left on this date.'

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-10 text-gray-900">
      <Link
        href={basePath}
        className="inline-flex items-center gap-2 text-sm text-gray-500 transition-colors hover:text-[#7B2D8E]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to consultations
      </Link>
      <header>
        <h1 className="text-xl font-semibold">New consultation</h1>
        <p className="mt-1 text-sm text-gray-500">
          Book a free consultation for a customer, with or without an account.
        </p>
      </header>

      <form onSubmit={submit} className="space-y-4">
        <section aria-labelledby="manual-customer" className={section}>
          <h2 id="manual-customer" className="text-sm font-semibold">Customer</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {customerFields.map(([name, label, type]) => (
              <div key={name} className="space-y-1.5">
                <Label htmlFor={`manual-${name}`}>{label}</Label>
                <Input
                  className="h-11 shadow-none"
                  id={`manual-${name}`}
                  name={name}
                  type={type}
                  required
                  minLength={name === 'phone' ? 5 : 1}
                  maxLength={name === 'phone' ? 50 : 255}
                  autoComplete="off"
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            If this email has an account, the booking is linked to it. Otherwise
            the customer gets a private tracking link.
          </p>
        </section>

        <section aria-labelledby="manual-when" className={section}>
          <h2 id="manual-when" className="text-sm font-semibold">Branch and time</h2>
          <div role="group" aria-label="Branch" className="grid grid-cols-2 gap-2">
            {branches.map((branch) => (
              <button
                key={branch.value}
                type="button"
                aria-pressed={location === branch.value}
                onClick={() => {
                  setTime('')
                  setLocation(branch.value)
                }}
                className={option(location === branch.value)}
              >
                {branch.label}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="manual-date">Date</Label>
            <Input
              className="h-11 shadow-none"
              id="manual-date"
              type="date"
              required
              min={lagosToday()}
              value={date}
              onChange={(e) => {
                setTime('')
                setDate(e.target.value)
              }}
            />
            <p className="text-xs text-gray-500">Consultations run Wednesday to Saturday.</p>
          </div>
          <div className="space-y-2">
            <p id="manual-time" className="text-sm font-medium">Time</p>
            {error ? (
              <div role="alert" className="rounded-lg bg-derma-50 p-3 text-sm font-medium text-derma-900">
                {error}
                <button
                  type="button"
                  className="ml-2 underline"
                  onClick={() => setRefresh((v) => v + 1)}
                >
                  Check again
                </button>
              </div>
            ) : (
              <p role="status" className="text-xs text-gray-500">{timeHint}</p>
            )}
            {!error && slots.length > 0 && (
              <div role="group" aria-labelledby="manual-time" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {slots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={time === slot}
                    disabled={loading || !available.includes(slot)}
                    onClick={() => {
                      setTime(slot)
                      setBookingError('')
                    }}
                    className={option(time === slot)}
                  >
                    {consultationTimeLabel(slot)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className={section}>
          <div className="space-y-1.5">
            <Label htmlFor="manual-notes">Customer notes (optional)</Label>
            <Textarea
              className="shadow-none"
              id="manual-notes"
              name="notes"
              maxLength={5000}
              placeholder="Relevant concerns or preferences"
            />
          </div>
        </section>

        {bookingError && (
          <p role="alert" className="rounded-lg bg-derma-50 p-3 text-sm font-medium text-derma-900">
            {bookingError}
          </p>
        )}
        <Button
          type="submit"
          disabled={saving || loading || !time}
          className="h-11 w-full bg-[#7B2D8E] text-white shadow-none hover:bg-[#5A1D6A]"
        >
          {saving ? 'Booking…' : 'Book consultation'}
        </Button>
      </form>
    </div>
  )
}
