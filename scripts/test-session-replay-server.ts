/** LOCAL TEST HARNESS ONLY — not imported by the site or build.
 * Install esbuild/tsx/playwright in a separate directory, then:
 * REPLAY_TEST_TOOLS=/opt/replaytest/node_modules tsx scripts/test-session-replay-server.ts
 * Uses ONLY the disposable local session_replay_proof PostgreSQL database.
 */
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { Pool } from 'pg'
import { NextRequest } from 'next/server'
import { createReplayStore } from '../lib/session-replay-store'
import { createReplayHandlers } from '../lib/session-replay-http'
import { replayPlayerDocument } from '../lib/session-replay-player'

async function main() {
  const tools = createRequire(`${process.env.REPLAY_TEST_TOOLS || '/opt/replaytest/node_modules'}/package.json`)
  const { build } = tools('esbuild')
  const postcss = createRequire(import.meta.url)('postcss')
  const tailwind = createRequire(import.meta.url)('@tailwindcss/postcss')
  const out = '/tmp/session-replay-proof'
  mkdirSync(out, { recursive: true })
  const css = await postcss([tailwind()]).process(readFileSync('app/globals.css', 'utf8'), { from: resolve('app/globals.css') })
  writeFileSync(`${out}/before-history.tsx`, execFileSync('git', ['show', `${process.env.REPLAY_TEST_BASE_REF || 'ff40784f'}:app/admin/users/[userId]/page-visits/page.tsx`]))
  writeFileSync(`${out}/next-stub.tsx`, `
    import React from '${resolve('node_modules/react/index.js')}';
    export const usePathname=()=>location.pathname==='/before'?'/admin/users/fixture-customer/page-visits':location.pathname;
    export const useSearchParams=()=>new URLSearchParams(location.search);
    export const useParams=()=>({id:location.pathname.split('/').pop(),userId:'fixture-customer'});
    export const useRouter=()=>({push:p=>location.href=p,refresh:()=>location.reload(),replace:p=>location.replace(p)});
    export const redirect=p=>location.href=p;
    export default function Link({href,children,prefetch,...p}){return <a href={typeof href==='string'?href:'#'} {...p}>{children}</a>}
  `)
  writeFileSync(`${out}/image-stub.tsx`, `import React from '${resolve('node_modules/react/index.js')}';export default function Image({src,alt,fill,priority,quality,unoptimized,loader,...p}){return <img src={src} alt={alt||''} {...p}/>}`)
  await build({
    entryPoints: ['tests/fixtures/session-replay-app.tsx'], outfile: `${out}/app.js`, bundle: true,
    nodePaths: [resolve('node_modules')],
    format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
    alias: { '@': resolve('.'), '@replay-test-before': `${out}/before-history.tsx`, 'next/navigation': `${out}/next-stub.tsx`, 'next/link': `${out}/next-stub.tsx`, 'next/image': `${out}/image-stub.tsx` },
    logLevel: 'warning',
  })
  writeFileSync(`${out}/app.css`, css.css + '\n' + (existsSync(`${out}/app.css`) ? readFileSync(`${out}/app.css`, 'utf8') : ''))
  const pool = new Pool({ host: '/var/run/postgresql', database: 'session_replay_proof', user: 'root' })
  const db = (text: string, params: unknown[] = []) => pool.query(text, params)
  if (process.env.REPLAY_TEST_RESET === '1') await db('DROP TABLE IF EXISTS replay_chunks, replay_sessions, replay_settings CASCADE')
  await db("CREATE TABLE IF NOT EXISTS users(id varchar(36) PRIMARY KEY, first_name text, last_name text); INSERT INTO users VALUES ('fixture-admin','Demo','Admin'),('fixture-customer','Ada','Okafor') ON CONFLICT DO NOTHING")
  await db(readFileSync('scripts/731-first-party-session-replay.sql', 'utf8'))
  const store = createReplayStore(db)
  await store.configure({ enabled: true, retentionDays: 7, dailyLimitMb: 100 }, 'fixture-admin')
  // Local cookie stands in for auth ONLY in this test server. Production uses
  // requireAdmin/getCurrentUser and has no fixture flag or bypass.
  let role = 'admin'
  const handlers = createReplayHandlers({
    store, admin: async () => { if (role !== 'admin') throw new Error(); return { id: 'fixture-admin', role: 'admin' } },
    currentUser: async () => ({ id: 'fixture-customer', role: 'user' }),
  } as any)
  createServer(async (req, res) => {
    try {
      const url = new URL(req.url!, 'http://localhost:3011'), path = url.pathname
      role = /fixture_role=staff/.test(req.headers.cookie || '') ? 'staff' : 'admin'
      if (path === '/app.js' || path === '/app.css' || path === '/font.ttf') {
        res.setHeader('Content-Type', path.endsWith('.js') ? 'application/javascript' : path.endsWith('.css') ? 'text/css' : 'font/ttf')
        res.end(readFileSync(`${out}${path}`)); return
      }
      if (path.startsWith('/vendor/') || path.startsWith('/images/')) {
        const file = resolve('public', `.${path}`)
        if (!file.startsWith(resolve('public') + '/') || !existsSync(file)) { res.writeHead(404).end(); return }
        res.setHeader('Content-Type', path.endsWith('.js') ? 'application/javascript' : 'image/png')
        res.end(readFileSync(file)); return
      }
      if (path.startsWith('/api/')) {
        const parts: Buffer[] = []
        for await (const chunk of req) parts.push(Buffer.from(chunk))
        const headers = new Headers()
        for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value)
        const request = new NextRequest(url, { method: req.method, headers, ...(['GET', 'HEAD'].includes(req.method!) ? {} : { body: Buffer.concat(parts) }) })
        let response: Response
        if (path === '/api/track/replay/config') response = await handlers.config(request)
        else if (path === '/api/track/replay/start') response = await handlers.start(request)
        else if (path === '/api/track/replay') response = await handlers.ingest(request)
        else if (path === '/api/admin/recordings') response = req.method === 'PATCH' ? await handlers.configure(request) : await handlers.collection(request)
        else if (/^\/api\/admin\/recordings\/[^/]+\/player$/.test(path)) {
          if (role !== 'admin') response = new Response('Admin access required', { status: 401 })
          else {
            const id = path.split('/')[4]
            const meta = await store.detail(id)
            if (!meta) response = new Response('Not found', { status: 404 })
            else { const doc = replayPlayerDocument(await store.events(id), url.origin); response = new Response(doc.html, { headers: { 'Content-Type': 'text/html', 'Content-Security-Policy': doc.csp } }) }
          }
        }
        else if (/^\/api\/admin\/recordings\/[^/]+$/.test(path)) response = req.method === 'DELETE' ? await handlers.remove(request, path.split('/').pop()!) : await handlers.detail(request, path.split('/').pop()!)
        else if (path === '/api/admin/users/fixture-customer/page-visits') response = Response.json({
          user: { first_name: 'Ada', last_name: 'Okafor' }, total: 2, nextCursor: null,
          visits: [
            { id: '2', path: '/services', title: 'Services | Dermaspace', referrer: null, created_at: new Date().toISOString() },
            { id: '1', path: '/cookies', title: 'Cookies & your choices | Dermaspace', referrer: null, created_at: new Date(Date.now() - 60000).toISOString() },
          ],
        })
        else response = Response.json({ notifications: [], stats: { consultations: { pending: 0 }, liveChat: { waiting: 0 }, users: { todayNew: 0 } }, baselines: {}, flags: [], count: 0 })
        res.writeHead(response.status, Object.fromEntries(response.headers))
        res.end(Buffer.from(await response.arrayBuffer())); return
      }
      res.setHeader('Content-Type', 'text/html')
      res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link href="/app.css" rel="stylesheet"><style>@font-face{font-family:'Lexend Deca';src:url('/font.ttf');font-weight:100 900}body{--font-lexend:'Lexend Deca';font-family:'Lexend Deca',sans-serif}${path === '/before' ? 'a[href="/admin/recordings"]{display:none!important}' : ''}</style></head><body><div id="app"></div><script src="/app.js"></script></body></html>`)
    } catch (e) { console.error(e); res.writeHead(500).end(String(e)) }
  }).listen(3011, '127.0.0.1', () => console.log('Replay proof server ready on 3011'))
}
main().catch(e => { console.error(e); process.exit(1) })
