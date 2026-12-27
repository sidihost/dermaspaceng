/** Presentation only: keep payment outcomes recognizable without hue alone. */
export const FAILED_PAYMENT_TONE = 'bg-derma-900 text-white font-semibold'
export const PAID_PAYMENT_TONE = 'bg-[#7B2D8E]/10 text-[#7B2D8E]'
export const PENDING_PAYMENT_TONE = 'bg-derma-100 text-derma-900 font-semibold'

export function paymentStatusTone(status: string): string {
  switch (status) {
    case 'failed':
    case 'error':
    case 'declined':
    case 'rejected':
    case 'overdue':
      return FAILED_PAYMENT_TONE
    case 'paid':
    case 'successful':
    case 'success':
    case 'completed':
      return PAID_PAYMENT_TONE
    case 'cancelled':
    case 'refunded':
      return 'bg-gray-100 text-gray-700 line-through'
    default:
      return PENDING_PAYMENT_TONE
  }
}
