import { NewConsultationForm } from '@/components/consultation/new-consultation-form'

export const metadata = { title: 'New consultation | Admin' }

// Access is checked by the admin consultations layout and again by the API.
export default function NewAdminConsultation() {
  return <NewConsultationForm basePath="/admin/consultations" />
}
