/* Throwaway-only Neon HTTP adapter + mail sink. No production service is used.
 * npm install --prefix /tmp/policy-harness pg playwright
 * POLICY_TEST_DATABASE_URL=postgresql://...@127.0.0.1/policy_test node tests/policy/local-services.cjs
 */
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const requireHarness = createRequire(path.join(process.env.POLICY_HARNESS_DIR || '/tmp/policy-harness', 'package.json'))
const { Pool } = requireHarness('pg')
const connectionString = process.env.POLICY_TEST_DATABASE_URL
const address = new URL(connectionString || 'http://invalid')
if (!['127.0.0.1', 'localhost'].includes(address.hostname) || !address.pathname.endsWith('/policy_test')) {
  throw Error('Refusing non-local / non-policy_test database. Use a throwaway Postgres.')
}
const pool = new Pool({ connectionString })
const out = process.env.POLICY_TEST_OUTPUT || '/tmp/policy-proof'
fs.mkdirSync(out, { recursive: true })
const messages = []
const keys = new Map()
function result(r) {
  return { fields: r.fields.map(f => ({ name: f.name, dataTypeID: f.dataTypeID })),
    rows: r.rows, rowCount: r.rowCount, command: r.command }
}
http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const body = Buffer.concat(chunks).toString()
  const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)) }
  if (req.url === '/mail' && req.method === 'POST') {
    const key = req.headers['idempotency-key']
    if (key && keys.has(key)) return send(200, { id: keys.get(key) })
    const message = JSON.parse(body)
    const id = `local-mail-${messages.length + 1}`
    messages.push({ id, key, ...message })
    if (key) keys.set(key, id)
    fs.writeFileSync(`${out}/messages.json`, JSON.stringify(messages, null, 2))
    fs.writeFileSync(`${out}/email-${messages.length}.html`, message.html)
    return send(200, { id })
  }
  if (req.url === '/messages') return send(200, messages)
  if (req.url === '/sql') {
    const client = await pool.connect()
    try {
      const data = JSON.parse(body)
      const one = async q => result(await client.query({
        text: q.query, values: q.params, rowMode: 'array', types: { getTypeParser: () => v => v },
      }))
      if (data.queries) {
        await client.query('BEGIN')
        const results = []
        for (const q of data.queries) results.push(await one(q))
        await client.query('COMMIT')
        return send(200, { results })
      }
      return send(200, await one(data))
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      return send(400, { message: error.message, code: error.code, detail: error.detail, constraint: error.constraint })
    } finally { client.release() }
  }
  send(404, { error: 'Not found' })
}).listen(5434, '127.0.0.1', () => console.log('Local Neon adapter and mail sink listening on 127.0.0.1:5434'))
