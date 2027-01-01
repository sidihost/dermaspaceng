import { NewConsultationForm } from '@/components/consultation/new-consultation-form'

export const metadata = { title: 'New consultation | Staff' }

// Access is checked by the staff layout and again by the API.
export default function NewStaffConsultation() {
  return <NewConsultationForm basePath="/staff/consultations" />
}
