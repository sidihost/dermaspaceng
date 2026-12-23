
import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ConsultationStage, ConsultationRequest, ConsultationProgress, consultationSteps } from './consultation-detail'
import { ConsultationResponsesSummary } from './consultation-responses-summary'
import { parseAppointment } from '@/lib/consultation-when'

;(globalThis as { React?: typeof React }).React = React
const created = '2026-12-23T10:00:00Z'
test('pending chips, status headings and submitted labels preserve role wording', () => {
  for (const role of ['admin', 'staff', 'customer'] as const) {
    const stage = renderToStaticMarkup(<ConsultationStage role={role} eyebrow="Consultation" name="Riley" avatar="RJ" status="pending" when={null} branch="Ikoyi" showAppointmentLabel={role === 'customer'} />)
    assert.ok(stage.includes(role === 'customer' ? '>Pending review<' : '>Pending<'))
    assert.equal(stage.includes('Awaiting confirmation'), role === 'customer')
    assert.ok(!stage.includes('font-serif'))
    const progress = renderToStaticMarkup(<ConsultationProgress role={role} status="pending" createdAt={created} when={null} />)
    assert.ok(progress.includes(`>${role === 'admin' ? 'Current status' : role === 'staff' ? 'Status' : 'Progress'}<`))
    assert.ok(progress.includes('Submitted'))
    assert.equal(consultationSteps('pending', created, null, role)[0].label, role === 'customer' ? 'Requested' : 'Submitted')
  }
})
test('appointment, branch and admin helpers retain main wording', () => {
  const when = parseAppointment('2026-12-28', '10:00 AM')
  const admin = renderToStaticMarkup(<ConsultationStage role="admin" eyebrow="Consultation #1" name="Riley" avatar="RJ" status="confirmed" when={when} branch="Ikoyi" />)
  assert.ok(admin.includes('Scheduled for'))
  assert.ok(admin.includes('Preferred branch'))
  assert.ok(admin.includes('Monday at 10:00 AM'))
  assert.equal(consultationSteps('pending', created, null, 'admin')[1].detail, 'Awaiting review')
  assert.equal(consultationSteps('confirmed', created, when, 'admin')[1].detail, 'Slot held for customer')
  assert.equal(consultationSteps('cancelled', created, null, 'admin')[1].detail, 'No longer happening')
  assert.equal(consultationSteps('completed', created, when, 'admin')[2].detail, 'Consultation wrapped')
  for (const [status, date, label] of [['pending', null, 'Status'], ['confirmed', when, 'Appointment'], ['cancelled', null, 'Cancelled']] as const) {
    const html = renderToStaticMarkup(<ConsultationStage role="customer" eyebrow="Consultation request" name="Riley" avatar="RJ" status={status} when={date} branch={null} showAppointmentLabel />)
    assert.ok(html.includes(`>${label}<`))
  }
})
test('concerns and notes each retain their own visible heading and normal font', () => {
  for (const [title, concernsTitle] of [['Customer notes', 'Skin concerns'], ['Customer message', 'Concerns'], ['Your note', 'Skin concerns']]) {
    const html = renderToStaticMarkup(<ConsultationRequest title={title} concernsTitle={concernsTitle} concerns={['Dry skin']} note="Please help" />)
    assert.ok(html.includes(`>${title}</h2>`))
    assert.ok(html.includes(`>${concernsTitle}</h2>`))
    assert.ok(!html.includes('font-serif'))
    const noNote = renderToStaticMarkup(<ConsultationRequest title={title} concernsTitle={concernsTitle} concerns={['Dry skin']} note={null} />)
    assert.ok(!noNote.includes(title))
  }
})
test('response summary restores headings, helper sentences and count-dependent CTA', () => {
  const reply = { id: 1, message: '', isStaff: true, createdAt: created, senderName: 'Team' }
  for (const count of [0, 1, 2]) {
    const html = renderToStaticMarkup(<ConsultationResponsesSummary href="/responses" replies={Array.from({ length: count }, (_, i) => ({ ...reply, id: String(i) }))} />)
    assert.ok(html.includes('Consultation responses'))
    assert.ok(html.includes(count > 1 ? 'View responses' : 'View response'))
    assert.ok(html.includes(count ? 'Read consultation guidance and send a response to our team on the dedicated responses page.' : 'View consultation responses or send a follow-up response on the dedicated responses page.'))
    if (count) {
      assert.ok(html.includes(`${count} ${count === 1 ? 'response' : 'responses'}`))
      assert.ok(html.includes('Attachment shared — open responses to view.'))
    }
  }
})
