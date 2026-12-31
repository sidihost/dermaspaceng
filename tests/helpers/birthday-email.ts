import { createRequire } from 'node:module'
import { load } from './route-module'

const require = createRequire(import.meta.url)
process.env.JWT_SECRET ||= 'birthday-fixture-secret-not-for-production'

/** Only the delivery boundary is replaced: this never sends mail or opens a DB. */
export function birthdayEmailFixture(overrides: Record<string, unknown> = {}) {
  const sent: any[] = []
  const imports: Record<string, unknown> = {
    './admin-alerts': {},
    './admin-alert-preferences': {},
    qrcode: {},
    './email-transport': { sendTransactionalEmail: async (mail: any) => { sent.push(mail); return true } },
  }
  for (const name of ['gift-card-code-helpers', 'gift-card-templates', 'email-senders', 'email-url', 'email-banner', 'email-footer', 'birthday-flyer', 'gift-card-email']) {
    imports[`./${name}`] = require(`../../lib/${name}.ts`)
  }
  return { api: load('lib/email.ts', { ...imports, ...overrides }), sent }
}
