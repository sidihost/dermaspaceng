/** Requires the local proof server and `pnpm dev` (no DATABASE_URL).
 * REPLAY_TEST_TOOLS=/opt/replaytest/node_modules node scripts/test-session-replay-browser.cjs
 * All customer data is synthetic; outputs are outside the repository.
 */
const { createRequire } = require('node:module')
const { readFileSync, writeFileSync, readdirSync, mkdirSync } = require('node:fs')
const { gunzipSync, gzipSync } = require('node:zlib')
const assert = require('node:assert/strict')
const tools = createRequire(`${process.env.REPLAY_TEST_TOOLS || '/opt/replaytest/node_modules'}/package.json`)
const { chromium } = tools('playwright')
const root = '/tmp/session-replay-proof'
const idFrom = r => r.id
async function main() {
  const candidates = readdirSync('/opt/viktor-playwright-browsers').filter(p => p.startsWith('chromium_headless_shell-')).sort((a,b) => Number(a.split('-').pop())-Number(b.split('-').pop()))
  const dir = `/opt/viktor-playwright-browsers/${candidates.pop()}`
  const { execFileSync } = require('node:child_process')
  const executablePath = execFileSync('find', [dir, '-maxdepth', '3', '-type', 'f', '(', '-name', 'headless_shell', '-o', '-name', 'chrome-headless-shell', ')'], { encoding: 'utf8' }).trim().split('\n')[0]
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  mkdirSync(`${root}/images`, { recursive: true })
  const errors = [], batches = []
  if (process.env.REPLAY_TEST_SKIP_CAPTURE !== '1') {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  let starts = 0, uploads = 0
  page.on('pageerror', e => errors.push(String(e)))
  await page.route('**/api/track/replay**', async route => {
    const request = route.request()
    if (request.url().endsWith('/start')) starts++
    if (request.url().endsWith('/replay') && request.method() === 'POST') {
      uploads++
      const zip = request.postDataBuffer()
      const raw = gunzipSync(zip).toString()
      for (const secret of ['REPLAY_TYPED_SECRET', 'REPLAY_HEALTH_SECRET', 'REPLAY_CHAT_SECRET', 'REPLAY_QUERY_SECRET']) assert.ok(!raw.includes(secret), secret)
      batches.push({ gzip: zip.length, raw: Buffer.byteLength(raw), seq: request.headers()['x-replay-seq'], events: JSON.parse(raw) })
    }
    const response = await route.fetch({ url: request.url().replace('localhost:3000', 'localhost:3011'), headers: { ...(await request.allHeaders()), host: 'localhost:3011', origin: 'http://localhost:3011', 'sec-fetch-site': 'same-origin' } })
    await route.fulfill({ response })
  })
  await page.goto('http://localhost:3000/cookies', { waitUntil: 'networkidle' })
  const beforeRequests = starts
  await page.waitForTimeout(1200)
  assert.equal(starts, beforeRequests, 'no recording without consent')
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(e=>/rrweb_record|session-replay-runtime/.test(e.name))), false, 'recorder chunk is not downloaded before consent')
  const accept = page.getByRole('button', { name: 'Accept all', exact: true })
  try { await accept.waitFor({ timeout: 15000 }) }
  catch (e) { await page.screenshot({ path: `${root}/images/capture-blocker.png`, fullPage: true }); console.log({ errors, body: (await page.locator('body').innerText()).slice(-2500) }); throw e }
  const issued = page.waitForResponse(r => r.url().endsWith('/api/track/replay/start'), { timeout: 20000 })
  await accept.click()
  assert.equal((await issued).status(), 201, 'server-issued session after consent')
  const began = Date.now()
  await page.waitForTimeout(2000)
  await page.evaluate(() => {
    const form = document.createElement('form')
    form.innerHTML = '<label>Private field<input id="replay-secret-field" /></label><p>REPLAY_HEALTH_SECRET</p>'
    document.body.append(form)
    const chat = document.createElement('div'); chat.dataset.replayBlock = ''; chat.textContent = 'REPLAY_CHAT_SECRET'; document.body.append(chat)
    history.replaceState(null, '', '/cookies?email=REPLAY_QUERY_SECRET#REPLAY_QUERY_SECRET')
  })
  await page.locator('#replay-secret-field').fill('REPLAY_TYPED_SECRET')
  for (let i = 0; i < 6; i++) { await page.evaluate(y => scrollTo(0, y), i % 2 ? 250 : 900); await page.waitForTimeout(3500) }
  const serviceLink = page.locator('a[href="/services"]').first()
  await serviceLink.click()
  await page.waitForURL('**/services', { timeout: 30000 })
  for (let i = 0; i < 8; i++) { await page.evaluate(y => scrollTo(0, y), i % 2 ? 200 : 1100); await page.waitForTimeout(3500) }
  const elapsedSeconds = (Date.now() - began) / 1000
  await page.waitForTimeout(10500)
  const uploadCount = uploads
  await page.goto('http://localhost:3000/signin', { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1500)
  assert.equal(uploads, uploadCount, 'private route does not upload')
  const payloadBytes = batches.reduce((n,b)=>n+b.gzip,0)
  assert.ok(batches.length > 0, 'at least one actual browser upload')
  writeFileSync(`${root}/capture-metrics.json`, JSON.stringify({ elapsedSeconds, starts, uploads, payloadBytes, gzipBytesPerMinute: Math.round(payloadBytes * 60 / elapsedSeconds), rawBytes: batches.reduce((n,b)=>n+b.raw,0), errors }, null, 2))
  writeFileSync(`${root}/captured-events.json`, JSON.stringify(batches.flatMap(b=>b.events)))
  console.log('Actual public-page capture:', readFileSync(`${root}/capture-metrics.json`, 'utf8'))
  await context.close()
  }

  const admin = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 })
  let ui = await admin.newPage()
  ui.on('pageerror', e=>errors.push(String(e)))
  await ui.goto('http://localhost:3011/before')
  await ui.getByRole('heading', { name: 'Pages visited', exact: true }).waitFor()
  await ui.getByText('Services | Dermaspace', { exact: true }).waitFor()
  await ui.evaluate(() => document.fonts.ready)
  await ui.screenshot({ path: `${root}/images/before-desktop.png`, fullPage: true })
  await ui.goto('http://localhost:3011/admin/recordings')
  await ui.getByRole('heading', { name: 'Recorded visits' }).waitFor()
  await ui.getByText('Ada Okafor', { exact: true }).first().waitFor()
  await ui.evaluate(() => document.fonts.ready)
  assert.equal(await ui.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await ui.screenshot({ path: `${root}/images/list-desktop.png`, fullPage: true })
  const response = await ui.request.get('http://localhost:3011/api/admin/recordings')
  const list = await response.json()
  const recording = list.recordings.find(r => r.page_count > 1) || list.recordings[0]
  assert.ok(recording)
  assert.ok(recording.page_count >= 2, 'one recording includes page changes')
  await ui.locator(`a[href="/admin/recordings/${idFrom(recording)}"]`).first().click()
  await ui.getByRole('button', { name: /Load recording/ }).click()
  await ui.getByRole('button', { name: 'Play', exact: true }).waitFor()
  await ui.waitForFunction(() => ![...document.querySelectorAll('button')].find(b=>b.textContent==='Play')?.disabled)
  await ui.getByRole('button', { name: 'Play', exact: true }).click()
  await ui.waitForTimeout(2200)
  assert.ok(!(await ui.getByLabel('Playback time', { exact: true }).innerText()).startsWith('0:00 /'), 'replay advances while playing')
  await ui.getByRole('button', { name: 'Pause', exact: true }).click()
  await ui.locator('aside button').filter({ hasText: '/services' }).first().click()
  await ui.waitForTimeout(300)
  assert.ok(!(await ui.getByLabel('Playback time', { exact: true }).innerText()).startsWith('0:00 /'), 'page jump seeks forward')
  await ui.getByRole('button', { name: 'Restart replay', exact: true }).click()
  await ui.waitForTimeout(300)
  assert.ok((await ui.getByLabel('Playback time', { exact: true }).innerText()).startsWith('0:00 /'), 'restart returns to beginning')
  await ui.getByLabel('Playback speed').selectOption('2')
  await ui.getByLabel('Playback position in seconds').focus()
  await ui.getByLabel('Playback position in seconds').press('Home')
  await ui.getByLabel('Playback position in seconds').press('ArrowRight')
  await ui.waitForTimeout(500)
  const replayFrame = ui.frames().find(f => /\/player$/.test(f.url()))
  assert.ok(replayFrame)
  const nested = replayFrame.childFrames()[0]
  assert.ok(nested)
  assert.equal(await replayFrame.locator('iframe').getAttribute('sandbox'), 'allow-same-origin')
  assert.ok(await nested.locator('body').count())
  assert.ok((await nested.locator('head style').count()) > 0, 'captured styles render')
  const network = []
  ui.on('request', r => { if (r.frame() === nested) network.push(r.url()) })
  await ui.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0) })
  await ui.waitForTimeout(250)
  await ui.screenshot({ path: `${root}/images/player-desktop.png`, fullPage: true })
  const phoneAdmin = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  ui = await phoneAdmin.newPage()
  await ui.goto(`http://localhost:3011/admin/recordings/${recording.id}`)
  await ui.getByRole('button', { name: /Load recording/ }).click()
  await ui.waitForFunction(() => ![...document.querySelectorAll('button')].find(b=>b.textContent==='Play')?.disabled)
  await ui.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0) })
  await ui.waitForTimeout(250)
  await ui.screenshot({ path: `${root}/images/player-phone.png`, fullPage: true })
  assert.equal(await ui.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await ui.getByRole('link', { name: 'All recordings', exact: true }).click()
  await ui.getByText('Ada Okafor', { exact: true }).first().waitFor()
  await ui.screenshot({ path: `${root}/images/list-phone.png`, fullPage: true })
  await ui.getByLabel('Filter by device').selectOption('desktop')
  await ui.getByRole('heading', { name: 'No recordings yet' }).waitFor()
  await ui.getByLabel('Filter by device').selectOption('')
  await ui.getByRole('link', { name: 'Recording settings', exact: true }).click()
  await ui.getByLabel('Keep recordings for').fill('5')
  await ui.getByRole('button', { name: 'Save settings', exact: true }).click()
  await ui.getByRole('status').filter({ hasText: 'Recording settings saved.' }).waitFor()
  await ui.screenshot({ path: `${root}/images/settings-phone.png`, fullPage: true })
  // Staff is denied both list and the raw player document in the test adapter.
  await ui.context().addCookies([{ name: 'fixture_role', value: 'staff', url: 'http://localhost:3011' }])
  assert.equal((await ui.request.get('http://localhost:3011/api/admin/recordings')).status(), 401)
  assert.equal((await ui.request.get(`http://localhost:3011/api/admin/recordings/${recording.id}/player`)).status(), 401)
  console.log(JSON.stringify({ assertions: 'capture, privacy sentinels, cross-page recording, play/pause/seek/speed, isolation, styles, filters, settings, staff denial, no horizontal overflow', images: `${root}/images`, network, errors }, null, 2))
  await browser.close()
}
main().catch(e=>{ console.error(e); process.exit(1) })
