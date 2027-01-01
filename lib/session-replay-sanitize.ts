import { generate, ident, parse, walk } from 'css-tree'
import { REPLAY_LIMITS, replayPath, type ReplayEvent } from './session-replay'

const blockedTags = new Set(['script', 'iframe', 'object', 'embed', 'input', 'textarea', 'select', 'option', 'form', 'canvas', 'video', 'audio', 'base', 'meta', 'link'])
const safeAttrs = new Set(['class', 'width', 'height', 'rr_width', 'rr_height', 'viewBox', 'viewbox', 'd', 'fill', 'stroke', 'stroke-width', 'xmlns', 'cx', 'cy', 'r', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'points', 'rx', 'ry', 'preserveAspectRatio', 'colspan', 'rowspan'])
const numeric = (n: unknown, min = -100000, max = 100000) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0
const masked = (text: unknown) => typeof text === 'string' ? text.replace(/\S/g, '*') : ''

/** Only immutable/public same-origin assets. No uploads, avatars, data URLs or query values. */
export function replayAsset(value: string, assetOrigin = 'https://replay.invalid'): string | null {
  try {
    const origin = new URL(assetOrigin).origin
    const url = new URL(value, origin)
    if (url.origin !== origin || url.search || url.hash || /[%\\]/.test(url.pathname)) return null
    return /^\/(?:images\/|_next\/static\/media\/)[a-zA-Z0-9_./-]+\.(?:png|jpe?g|webp|avif|gif|svg|woff2?)$/.test(url.pathname) ? url.pathname : null
  } catch { return null }
}

export function replayCss(value: unknown, assetOrigin = 'https://replay.invalid', inline = false): string {
  if (typeof value !== 'string' || value.length > REPLAY_LIMITS.batchRaw) return ''
  try {
    const ast = parse(value, { context: inline ? 'declarationList' : 'stylesheet', parseCustomProperty: true })
    walk(ast, {
      enter(node, item, list) {
        if (node.type === 'Atrule' && ident.decode(node.name).toLowerCase() === 'import') {
          if (item) list.remove(item)
          return walk.skip
        }
        if (node.type !== 'Declaration') return
        const property = ident.decode(node.property).toLowerCase()
        let unsafe = ['content', 'behavior', '-moz-binding'].includes(property)
        walk(node.value, child => {
          if (child.type === 'Url') child.value = replayAsset(child.value, assetOrigin) || 'data:,'
          if (child.type === 'Function' && /^(?:-webkit-)?image-set$|^expression$|^url$/i.test(ident.decode(child.name))) unsafe = true
          if (child.type === 'Raw') unsafe = true
        })
        if (unsafe && item) list.remove(item)
        return walk.skip
      },
    })
    return generate(ast)
  } catch { return '' }
}

function attributes(value: unknown, assetOrigin: string, mutation = false): Record<string, string | number | null> {
  if (!value || typeof value !== 'object') return {}
  const out: Record<string, string | number | null> = {}
  for (const [key, v] of Object.entries(value)) {
    if (mutation && v === null && (safeAttrs.has(key) || ['src', 'style', '_cssText'].includes(key))) { out[key] = null; continue }
    if (typeof v !== 'string' && typeof v !== 'number') continue
    if (safeAttrs.has(key) && String(v).length <= 16000) out[key] = v
    else if (key === 'style' || key === '_cssText') out[key] = replayCss(v, assetOrigin, key === 'style')
    else if (key === 'src' && typeof v === 'string') {
      const asset = replayAsset(v, assetOrigin)
      if (asset) out.src = asset
    }
  }
  return out
}

/** A second scrub before upload, and AGAIN on the server. No arbitrary event payloads.
 * Untrusted recordings never supply executable attributes, URLs or input events.
 */
export function sanitizeReplayEvents(input: unknown, assetOrigin = 'https://replay.invalid'): ReplayEvent[] {
  if (!Array.isArray(input) || input.length > REPLAY_LIMITS.eventsPerBatch) throw new Error('Invalid event batch')
  let nodes = 0
  function node(n: any, style = false, depth = 0): any {
    if (!n || typeof n !== 'object' || !Number.isInteger(n.id) || ++nodes > 60000 || depth > 100) throw new Error('Invalid snapshot')
    if (n.type === 0) return { type: 0, id: n.id, childNodes: children(n.childNodes, false, depth) }
    if (n.type === 1) return { type: 1, id: n.id, name: 'html', publicId: '', systemId: '' }
    if (n.type === 3) return { type: 3, id: n.id, textContent: style || n.isStyle ? replayCss(n.textContent, assetOrigin) : masked(n.textContent), ...(style || n.isStyle ? { isStyle: true } : {}) }
    if (n.type !== 2 || typeof n.tagName !== 'string' || !/^[a-zA-Z][a-zA-Z0-9-]*$/.test(n.tagName)) return { type: 5, id: n.id, textContent: '' }
    const tagName = n.tagName.toLowerCase()
    // rrweb represents captured production <link rel=stylesheet> nodes as
    // links with _cssText, not style nodes. Convert to an inert inline style.
    if (tagName === 'link' && typeof n.attributes?._cssText === 'string') {
      return { type: 2, id: n.id, tagName: 'style', attributes: { _cssText: replayCss(n.attributes._cssText, assetOrigin) }, childNodes: [] }
    }
    if (blockedTags.has(tagName)) {
      const dimensions: Record<string, string> = {}
      for (const key of ['rr_width', 'rr_height']) {
        const value = n.attributes?.[key]
        if (typeof value === 'string' && /^\d{1,5}(?:\.\d{1,8})?px$/.test(value)) dimensions[key] = value
      }
      return { type: 2, id: n.id, tagName: 'div', attributes: { class: 'rr-block', style: 'min-height:24px;background:#f3e7f6', ...dimensions }, childNodes: [] }
    }
    const attrs = attributes(n.attributes, assetOrigin)
    if (tagName === 'img' && !attrs.src) {
      const style = typeof attrs.style === 'string' ? attrs.style : ''
      attrs.style = /(?:^|;)visibility:hidden(?:;|$)/.test(style) ? style : `${style ? `${style};` : ''}visibility:hidden`
    }
    return { type: 2, id: n.id, tagName, attributes: attrs, childNodes: children(n.childNodes, tagName === 'style', depth), ...(n.isSVG ? { isSVG: true } : {}) }
  }
  function children(items: unknown, style: boolean, depth: number): any[] {
    return Array.isArray(items) ? items.map(n => node(n, style, depth + 1)) : []
  }
  const result: ReplayEvent[] = []
  for (const event of input) {
    if (!event || !Number.isInteger(event.type) || !Number.isFinite(event.timestamp) || event.timestamp < 0 || !event.data || typeof event.data !== 'object') continue
    const e = event as ReplayEvent, d = e.data
    let data: Record<string, any> | null = null
    if (e.type === 2 && d.node) data = { node: node(d.node), initialOffset: { top: numeric(d.initialOffset?.top), left: numeric(d.initialOffset?.left) } }
    if (e.type === 4) {
      const path = replayPath(d.href)
      if (path) data = { href: path, width: numeric(d.width, 1, 4096), height: numeric(d.height, 1, 4096) }
    }
    if (e.type === 5 && d.tag === 'route' && replayPath(d.payload?.path)) data = { tag: 'route', payload: { path: replayPath(d.payload.path) } }
    if (e.type === 3) {
      if (d.source === 0) data = {
        source: 0,
        texts: Array.isArray(d.texts) ? d.texts.map((t: any) => ({ id: numeric(t.id), value: masked(t.value) })) : [],
        attributes: Array.isArray(d.attributes) ? d.attributes.map((a: any) => ({ id: numeric(a.id), attributes: attributes(a.attributes, assetOrigin, true) })) : [],
        removes: Array.isArray(d.removes) ? d.removes.map((r: any) => ({ parentId: numeric(r.parentId), id: numeric(r.id) })) : [],
        adds: Array.isArray(d.adds) ? d.adds.map((a: any) => ({ parentId: numeric(a.parentId), nextId: typeof a.nextId === 'number' ? numeric(a.nextId) : null, node: node(a.node) })) : [],
      }
      if ([1, 6].includes(d.source) && Array.isArray(d.positions)) data = { source: d.source, positions: d.positions.slice(0, 1000).map((p: any) => ({ x: numeric(p.x), y: numeric(p.y), id: numeric(p.id), timeOffset: numeric(p.timeOffset, -60000, 60000) })) }
      if (d.source === 2) data = { source: 2, type: numeric(d.type, 0, 10), id: numeric(d.id), x: numeric(d.x), y: numeric(d.y) }
      if (d.source === 3) data = { source: 3, id: numeric(d.id), x: numeric(d.x), y: numeric(d.y) }
      if (d.source === 4) data = { source: 4, width: numeric(d.width, 1, 4096), height: numeric(d.height, 1, 4096) }
    }
    if (data) result.push({ type: e.type, timestamp: e.timestamp, data })
  }
  return result
}

