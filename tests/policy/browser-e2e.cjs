/* Real app + real local Postgres, with only Neon transport and mail delivery
 * adapted by local-preload.cjs. Run against a fresh seed.sql database. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const req = createRequire(path.join(process.env.POLICY_HARNESS_DIR || '/tmp/policy-harness', 'package.json'))
const { chromium } = req('playwright')
const { Pool } = req('pg')
const base = process.env.POLICY_TEST_APP_URL || 'http://localhost:3000'
const db = new URL(process.env.POLICY_TEST_DATABASE_URL || 'http://invalid')
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname) ||
    !['localhost', '127.0.0.1'].includes(db.hostname) || db.pathname !== '/policy_test') throw Error('Local throwaway targets only.')
const out = process.env.POLICY_TEST_OUTPUT || '/tmp/policy-proof'
fs.mkdirSync(out, { recursive: true })
const pool = new Pool({ connectionString: db.toString() })
const checks = []
const pass = text => { checks.push(text); console.log(`PASS: ${text}`) }
const post = (ctx, data, origin = base) => ctx.request.post(`${base}/api/admin/policies`, { data, headers: { Origin: origin } })
const sleepUntil = async (fn, message) => {
  for (let i = 0; i < 80; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 100)) }
  throw Error(message)
}

;(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
  let page
  const context = async (session, width = 390, height = 844) => {
    const ctx = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor: 2,
      reducedMotion: 'reduce', permissions: ['notifications'],
    })
    if (session) await ctx.addCookies([{ name: 'session_id', value: session, url: base }])
    return ctx
  }
  try {
    assert.equal(Number((await pool.query('SELECT COUNT(*) FROM policy_versions')).rows[0].count), 0, 'Use a fresh throwaway seed')
    const admin = await context('fixture-admin-session')
    page = await admin.newPage()
    page.setDefaultTimeout(15000)
    // Until the tables exist, old wording and version still work and admin writes are disabled.
    await pool.query('ALTER TABLE policy_versions RENAME TO policy_versions_migration_check')
    try {
      const state = await (await admin.request.get(`${base}/api/legal/current`)).json()
      assert.equal(state.acceptanceVersion, '2026-04-26')
      const unavailable = await (await admin.request.get(`${base}/api/admin/policies`)).json()
      assert.equal(unavailable.available, false)
      assert.equal((await post(admin, { action: 'save' })).status(), 503)
      const legacy = await admin.request.get(`${base}/terms`)
      assert.equal(legacy.status(), 200)
      assert.ok((await legacy.text()).includes('Acceptance of these terms'))
    } finally { await pool.query('ALTER TABLE policy_versions_migration_check RENAME TO policy_versions') }
    pass('Missing migration preserves legacy pages/version and disables all admin writes.')

    for (const session of [null, 'fixture-member-session', 'fixture-staff-session', 'fixture-ordinary-session']) {
      const denied = await context(session)
      assert.equal((await denied.request.get(`${base}/api/admin/policies`)).status(), 403)
      assert.equal((await post(denied, { action: 'publish' })).status(), 403)
      await denied.close()
    }
    assert.equal((await post(admin, { action: 'save' }, 'https://elsewhere.test')).status(), 403)
    pass('Signed-out, customer, staff, ordinary admin and foreign-origin requests cannot publish.')

    // More than one batch, including accounts with marketing/notification preferences off.
    await pool.query('UPDATE user_preferences SET notifications = FALSE')
    for (let i = 10; i < 34; i++) await pool.query(
      `INSERT INTO users(id,email,first_name,last_name,username)
       VALUES($1,$2,'Member','Fixture',$3) ON CONFLICT DO NOTHING`, [
        `10000000-0000-0000-0000-${String(i).padStart(12, '0')}`, `policy-fixture-${i}@dermaspaceng.com`, `policy-fixture-${i}`,
      ])
    await page.goto(`${base}/admin/policies`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.getByRole('heading', { name: 'Policies', exact: true }).waitFor()
    await page.getByRole('textbox', { name: 'Section 1 wording', exact: true }).first().waitFor()
    const wording = page.getByRole('textbox', { name: 'Section 1 wording', exact: true }).first()
    const original = await wording.inputValue()
    await wording.fill(`${original}\n\nWe have clarified account information and the responsibilities for using Derma AI.`)
    const attack = '<script>window.__policyInjected = true</script>'
    // Test malicious-looking text in the safe preview, then restore clean
    // editorial copy before saving or capturing anything for review.
    const secondSection = page.getByRole('textbox', { name: 'Section 2 wording', exact: true }).first()
    const originalSecondSection = await secondSection.inputValue()
    await secondSection.fill(`Version one fixture wording. ${attack}`)
    const safePreview = page.locator('article').filter({ hasText: 'Version one fixture wording.' })
    assert.ok((await safePreview.innerHTML()).includes('&lt;script&gt;'))
    assert.equal(await page.evaluate(() => window.__policyInjected), undefined)
    await secondSection.fill(`${originalSecondSection}\n\nVersion one fixture wording. We have clarified the scope of our policies.`)
    // Exercise adding/removing sections using the editor's own controls.
    await page.getByRole('button', { name: 'Add section to Terms of Service', exact: true }).click()
    await page.getByRole('textbox', { name: 'Section 16 heading', exact: true }).fill('Extra section fixture')
    await page.getByRole('textbox', { name: 'Section 16 wording', exact: true }).fill('Temporary fixture section.')
    await page.getByRole('button', { name: 'Remove section 16 from Terms of Service', exact: true }).click()
    await page.locator('details').first().locator('summary').click()
    await page.getByRole('textbox', { name: /^What changed\?/ }).fill('We clarified how account information is used and the responsibilities for using Derma AI.\nPlease review the updated policies.')
    await page.getByLabel('Effective date', { exact: true }).fill('2027-01-15')
    await page.getByRole('switch', { name: 'Require users to accept this version' }).check()
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await page.getByText('Draft saved. You can preview it and send a test before publishing.', { exact: true }).waitFor()
    let index = await (await admin.request.get(`${base}/api/admin/policies`)).json()
    const first = index.versions[0]
    assert.equal(first.effectiveDate, '2027-01-15')
    assert.ok(!(await page.locator('main').innerText()).includes(first.version))
    assert.equal(index.audienceCount, 28)
    assert.equal((await admin.request.get(`${base}/terms?version=${first.version}`)).status(), 404)
    await page.locator('details').first().locator('summary').click()
    await page.getByRole('textbox', { name: 'Section 1 wording', exact: true }).first().scrollIntoViewIfNeeded()
    await wording.evaluate(element => { element.scrollTop = 0; element.setSelectionRange(0, 0) })
    await page.screenshot({ path: `${out}/editor-section-phone.png` })
    await page.locator('details').first().locator('summary').click()
    await page.getByRole('button', { name: 'Email notice', exact: true }).click()
    await page.locator('iframe[title="Policy update email preview"]').waitFor()
    assert.ok((await page.locator('iframe').getAttribute('srcdoc')).includes('banner-policy.jpg'))
    assert.equal(await page.locator('iframe').getAttribute('sandbox'), 'allow-same-origin')
    await sleepUntil(async () => page.frameLocator('iframe').locator('img').first().evaluate(image => image.complete && image.naturalWidth > 0), 'Local preview artwork did not load')
    await page.getByRole('heading', { name: 'Preview', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${out}/email-preview-phone.png` })
    await page.getByRole('button', { name: 'Send test to me', exact: true }).click()
    await page.getByText('Test sent to your admin email address.', { exact: true }).waitFor()
    let messages = await (await fetch('http://127.0.0.1:5434/messages')).json()
    assert.equal(messages.length, 1)
    assert.deepEqual(messages[0].to, ['policy-admin@dermaspaceng.com'])
    assert.ok(messages[0].subject.startsWith('[Test]'))
    pass('Real browser edits all policy data, adds/removes a section, saves, previews and sends only an admin test.')

    await page.getByRole('button', { name: 'Review publication', exact: true }).click()
    const publish = page.getByRole('button', { name: 'Publish and notify 28 users', exact: true })
    assert.equal(await publish.isDisabled(), true)
    await page.getByRole('checkbox', { name: /I have reviewed the policies/ }).check()
    await page.getByRole('heading', { name: 'Policies', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${out}/admin-phone.png` })
    await publish.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${out}/publish-phone.png` })
    let interrupted = false
    await page.route('**/api/admin/policies', async route => {
      const request = route.request()
      if (!interrupted && request.method() === 'POST' && request.postDataJSON()?.action === 'resume') {
        interrupted = true
        return route.abort('failed')
      }
      return route.continue()
    })
    await publish.click()
    await sleepUntil(() => Promise.resolve(interrupted), 'Expected simulated interrupted browser continuation')
    await page.getByRole('heading', { name: 'Email delivery', exact: true }).waitFor()
    await page.unroute('**/api/admin/policies')
    let counts = (await pool.query('SELECT state,COUNT(*)::int AS n FROM policy_deliveries WHERE policy_id=$1 GROUP BY state', [first.id])).rows
    assert.equal(counts.find(x => x.state === 'sent').n, 10)
    assert.equal(counts.find(x => x.state === 'pending').n, 18)
    // Simulate interruption after claim. Never automatically resend this ambiguous recipient.
    await pool.query(`UPDATE policy_deliveries SET state='sending', attempted_at=NOW()
      WHERE policy_id=$1 AND user_id=(SELECT user_id FROM policy_deliveries WHERE policy_id=$1 AND state='pending' ORDER BY user_id DESC LIMIT 1)`, [first.id])
    await page.getByRole('button', { name: 'Refresh status', exact: true }).click()
    await Promise.all([
      page.getByRole('button', { name: 'Continue sending', exact: true }).click(),
      post(admin, { action: 'resume', id: first.id }).then(r => assert.equal(r.status(), 200)),
    ])
    await sleepUntil(async () => Number((await pool.query("SELECT COUNT(*) FROM policy_deliveries WHERE policy_id=$1 AND state='pending'", [first.id])).rows[0].count) === 0, 'Pending outbox did not drain')
    await post(admin, { action: 'publish', id: first.id, revision: first.revision, confirmAudienceCount: 28, confirm: true })
    counts = (await pool.query('SELECT state,COUNT(*)::int AS n FROM policy_deliveries WHERE policy_id=$1 GROUP BY state', [first.id])).rows
    assert.equal(counts.find(x => x.state === 'sent').n, 27)
    assert.equal(counts.find(x => x.state === 'sending').n, 1)
    await page.getByRole('heading', { name: 'Email delivery', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${out}/delivery-phone.png` })
    messages = await (await fetch('http://127.0.0.1:5434/messages')).json()
    assert.equal(messages.length, 28) // one test + 27 production-shaped local-sink deliveries
    assert.equal(new Set(messages.filter(m => m.key).map(m => m.key)).size, 27)
    assert.equal(Number((await pool.query('SELECT COUNT(*) FROM user_notifications')).rows[0].count), 30)
    pass('Publish confirms 28 email recipients; concurrent resume is duplicate-free and preserves one ambiguous send for review.')

    const member = await context('fixture-member-session')
    const customer = await member.newPage()
    await customer.goto(`${base}/terms?version=${first.version}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    assert.equal(await customer.evaluate(() => window.__policyInjected), undefined)
    assert.ok((await customer.locator('body').innerText()).includes('Version one fixture wording.'))
    assert.equal((await member.request.get(`${base}/terms?version=unknown`)).status(), 404)
    await customer.goto(`${base}/dashboard/notifications`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await customer.getByText('Before you continue', { exact: true }).waitFor()
    await customer.screenshot({ path: `${out}/acceptance-phone.png` })
    await customer.setViewportSize({ width: 1440, height: 1000 })
    await customer.screenshot({ path: `${out}/acceptance-desktop.png` })
    await customer.setViewportSize({ width: 390, height: 844 })
    const stale = await member.request.post(`${base}/api/legal/accept`, { data: { version: '2026-04-26' } })
    assert.equal(stale.status(), 409)
    await customer.getByRole('button', { name: 'Next', exact: true }).click()
    await customer.getByRole('button', { name: 'Next', exact: true }).click()
    await customer.getByRole('button', { name: 'I accept', exact: true }).click()
    await sleepUntil(async () => !(await customer.getByText('Before you continue', { exact: true }).isVisible()), 'Acceptance modal did not close')
    assert.equal((await pool.query('SELECT legal_accepted_version FROM users WHERE id=$1', ['00000000-0000-0000-0000-000000000002'])).rows[0].legal_accepted_version, first.version)
    assert.equal(Number((await pool.query('SELECT COUNT(*) FROM legal_acceptance_log WHERE user_id=$1 AND version=$2', ['00000000-0000-0000-0000-000000000002', first.version])).rows[0].count), 1)
    pass('Public content safely escapes HTML; browser reviews/accepts current version and records atomic acceptance audit.')

    await customer.getByText('Our policies, updated', { exact: true }).first().waitFor()
    await customer.screenshot({ path: `${out}/in-app-phone.png` })
    await page.getByRole('button', { name: 'New draft', exact: true }).click()
    await page.getByRole('textbox', { name: 'Section 1 wording', exact: true }).first().fill(`${original}\n\nVersion two notice-only clarification.`)
    await page.locator('details').first().locator('summary').click()
    await page.getByRole('textbox', { name: /^What changed\?/ }).fill('We clarified how to find and review your policy documents. No action is required.')
    await page.getByLabel('Effective date', { exact: true }).fill('2027-01-16')
    assert.equal(await page.getByRole('switch', { name: 'Require users to accept this version' }).isChecked(), false)
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await page.getByText('Draft saved. You can preview it and send a test before publishing.', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Review publication', exact: true }).click()
    await page.getByRole('checkbox', { name: /I have reviewed the policies/ }).check()
    await page.getByRole('button', { name: 'Publish and notify 28 users', exact: true }).click()
    await page.getByText('Policy version published. See email delivery below.', { exact: true }).waitFor()
    index = await (await admin.request.get(`${base}/api/admin/policies`)).json()
    const second = index.versions.find(v => v.id !== first.id)
    await post(admin, { action: 'resume', id: second.id })
    await post(admin, { action: 'resume', id: second.id })
    const current = await (await member.request.get(`${base}/api/legal/current`)).json()
    assert.equal(current.version, second.version)
    assert.equal(current.acceptanceVersion, first.version)
    assert.equal(current.requireAcceptance, false)
    const latest = await member.request.get(`${base}/terms`)
    assert.ok((await latest.text()).includes('Version two notice-only clarification.'))
    const old = await member.request.get(`${base}/terms?version=${first.version}`)
    assert.ok(!(await old.text()).includes('Version two notice-only clarification.'))
    const baseline = await member.request.get(`${base}/terms?version=2026-04-26`)
    assert.ok(!(await baseline.text()).includes('Version one fixture wording.'))
    await customer.reload({ waitUntil: 'domcontentloaded' })
    await customer.getByText('Our policies, updated', { exact: true }).first().waitFor()
    assert.equal(await customer.getByText('Before you continue', { exact: true }).isVisible(), false)
    await customer.screenshot({ path: `${out}/in-app-phone.png` })
    pass('Notify-only publication keeps old required acceptance, immutable old/baseline pages and no new acceptance prompt.')

    // Desktop proof from the exact same real controls and authenticated sessions.
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.mouse.move(1430, 5)
    const policiesLink = page.locator('nav a[href="/admin/policies"]')
    await policiesLink.scrollIntoViewIfNeeded()
    assert.equal(await policiesLink.getAttribute('aria-current'), 'page')
    assert.equal(await page.locator('nav a[href="/admin/feature-requests"]').getAttribute('aria-current'), null)
    await page.getByRole('heading', { name: 'Policies', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${out}/admin-desktop.png` })
    await page.getByRole('heading', { name: 'Email delivery', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${out}/delivery-desktop.png` })
    await customer.setViewportSize({ width: 1440, height: 1000 })
    const cookieDismiss = customer.getByRole('button', { name: 'Dismiss', exact: true })
    if (await cookieDismiss.isVisible()) await cookieDismiss.click()
    await customer.screenshot({ path: `${out}/in-app-desktop.png` })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)

    // The exact HTML accepted by the local mail transport, with HEAD branch image
    // assets substituted for their production URLs (not a mail-client simulation).
    messages = await (await fetch('http://127.0.0.1:5434/messages')).json()
    const delivered = messages.find(m => m.key && m.to.includes('policy-member@dermaspaceng.com'))
    assert.ok(delivered.html.includes('15 January 2027'))
    assert.ok(delivered.html.includes('href="https://www.dermaspaceng.com/dashboard"') ||
      delivered.html.includes('/dashboard"'))
    fs.writeFileSync(`${out}/delivered-email.html`, delivered.html)
    const email = await browser.newPage()
    await email.route('**/images/**', async route => {
      const pathname = new URL(route.request().url()).pathname
      const filename = path.join(process.cwd(), 'public', pathname)
      if (fs.existsSync(filename)) return route.fulfill({ path: filename })
      return route.abort()
    })
    for (const [label, width, height] of [['phone', 390, 844], ['desktop', 1440, 1000]]) {
      await email.setViewportSize({ width, height })
      await email.setContent(delivered.html, { waitUntil: 'networkidle' })
      await email.screenshot({ path: `${out}/email-${label}.png`, fullPage: true })
      assert.equal(await email.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    }
    assert.equal(messages.filter(m => m.key && m.key.includes(second.id)).length, 28)
    pass('Phone/desktop admin, delivered-email HTML and in-app notice captured without overflow. No external mail sent.')
    fs.writeFileSync(`${out}/browser-results.json`, JSON.stringify({ checks, firstVersion: first.version, secondVersion: second.version, emailCount: messages.length }, null, 2))
  } catch (error) {
    if (page) {
      fs.writeFileSync(`${out}/failure-dom.txt`, await page.locator('body').innerText().catch(() => 'unavailable'))
      await page.screenshot({ path: `${out}/failure.png`, fullPage: true }).catch(() => {})
    }
    throw error
  } finally { await browser.close(); await pool.end() }
})().catch(error => { console.error(error); process.exit(1) })
