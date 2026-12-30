/** Safe diagnostics: never reflect provider response bodies, endpoints or key values. */
export function pushSendError(status?: number): string {
  const reasons: Record<number, string> = {
    400: 'The push service rejected the subscription or payload. Reconnect this device.',
    401: 'Push authentication failed. Check that the VAPID keys match the key used by this device.',
    403: 'Push authentication was rejected. Check the VAPID key pair and reconnect this device.',
    404: 'This subscription has expired. Reconnect this device.',
    410: 'This subscription has expired. Reconnect this device.',
    413: 'The notification payload is too large.',
    429: 'The push service is rate limiting requests. Try again later.',
  }
  if (!status) return 'Push could not be sent: network, subscription or server configuration error. Reconnect this device; if it persists, check server logs.'
  return `Push service HTTP ${status}: ${reasons[status] || 'The push service could not accept the notification. Try again later.'}`
}
