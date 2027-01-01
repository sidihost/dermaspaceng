'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog'
import { consultationTimeLabel } from '@/lib/consultation-slots'

/** Shared by admin and staff. Customer details always belong to the customer. */
export function NewConsultation({ onBooked }: { onBooked: () => void }) {
  const [open, setOpen] = useState(false)
  const [location, setLocation] = useState('vi')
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
    if (!open || !date) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetch(`/api/consultation/availability?location=${location}&date=${date}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        return data
      })
      .then((data) => setAvailable(data.available))
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(err.message || 'Could not check times.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [location, date, open, refresh])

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
        if (response.status === 409) {
          setTime('')
          setRefresh((v) => v + 1)
        }
        throw new Error(data.error || 'Could not book the consultation.')
      }
      setOpen(false)
      setDate('')
      onBooked()
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Please try again.')
    } finally {
      setSaving(false)
    }
  }
  const fieldClass =
    'w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm'
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!saving) {
          setOpen(value)
          setBookingError('')
          setError('')
        }
      }}
    >
      <DialogTrigger asChild>
        <Button className="bg-[#7B2D8E] text-white hover:bg-[#5A1D6A] shadow-none">
          New consultation
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg shadow-none">
        <DialogHeader>
          <DialogTitle>New consultation</DialogTitle>
          <DialogDescription>
            Book a free consultation for a customer, with or without an account.
            Times are in Lagos time.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['firstName', 'First name', 'text'],
                ['lastName', 'Last name', 'text'],
                ['email', 'Customer email', 'email'],
                ['phone', 'Customer phone', 'tel'],
              ] as const
            ).map(([name, label, type]) => (
              <div key={name} className="space-y-1.5">
                <Label htmlFor={`manual-${name}`}>{label}</Label>
                <Input
                  className="shadow-none"
                  id={`manual-${name}`}
                  name={name}
                  type={type}
                  required
                  maxLength={name === 'phone' ? 50 : 255}
                  autoComplete="off"
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            An existing account is linked by email. Otherwise the customer
            receives a private tracking link.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="manual-location">Branch</Label>
              <select
                id="manual-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className={fieldClass}
              >
                <option value="vi">Victoria Island</option>
                <option value="ikoyi">Ikoyi</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="manual-date">Date</Label>
              <Input
                className="shadow-none"
                id="manual-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="manual-time">Available time</Label>
            <select
              id="manual-time"
              required
              className={fieldClass}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              disabled={loading || !available.length}
            >
              <option value="">
                {loading
                  ? 'Checking times…'
                  : date && !available.length
                    ? 'No available times'
                    : 'Choose a time'}
              </option>
              {available.map((slot) => (
                <option key={slot} value={slot}>
                  {consultationTimeLabel(slot)}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500">
              Wednesday–Saturday. Taken times cannot be selected.
            </p>
          </div>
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
          {bookingError && (
            <p
              role="alert"
              className="rounded-lg bg-derma-50 p-3 text-sm font-medium text-derma-900"
            >
              {bookingError}
            </p>
          )}
          {error && (
            <div
              role="alert"
              className="rounded-lg bg-derma-50 p-3 text-sm font-medium text-derma-900"
            >
              {error}
              <button
                type="button"
                className="ml-2 underline"
                onClick={() => setRefresh((v) => v + 1)}
              >
                Refresh times
              </button>
            </div>
          )}
          <Button
            type="submit"
            disabled={saving || loading || !time}
            className="w-full bg-[#7B2D8E] text-white hover:bg-[#5A1D6A] shadow-none"
          >
            {saving ? 'Booking…' : 'Book consultation'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
