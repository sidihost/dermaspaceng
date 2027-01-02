import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { load } from './helpers/route-module'

// Inspect real JSX roots, not a file-wide marker/string match: putting the
// attribute on a message, form or nested text node must not satisfy these.
function component(path: string, name: string) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const fn = source.statements.find((node): node is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(node) && node.name?.text === name)
  assert.ok(fn?.body, `${path}: missing ${name}`)
  const returns: ts.Expression[] = []
  function visit(node: ts.Node) {
    if (ts.isFunctionLike(node)) return // Ignore callbacks and nested components.
    if (ts.isReturnStatement(node) && node.expression) returns.push(unwrap(node.expression))
    ts.forEachChild(node, visit)
  }
  visit(fn.body)
  return returns.filter((node) => node.kind !== ts.SyntaxKind.NullKeyword)
}

function unwrap(node: ts.Expression): ts.Expression {
  return ts.isParenthesizedExpression(node) ? unwrap(node.expression) : node
}

function opening(node: ts.Node) {
  assert.ok(ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node), 'expected an actual JSX root')
  return ts.isJsxElement(node) ? node.openingElement : node
}

function assertBlocked(node: ts.Node, label: string) {
  const root = opening(node)
  const marker = root.attributes.properties.find((attribute) =>
    ts.isJsxAttribute(attribute) && attribute.name.getText() === 'data-replay-block')
  assert.ok(marker && ts.isJsxAttribute(marker), `${label}: whole JSX root must carry data-replay-block`)
  assert.ok(!marker.initializer || (ts.isStringLiteral(marker.initializer) && marker.initializer.text !== 'false'),
    `${label}: marker must be unconditional`)
}

for (const [path, name] of [
  ['components/auth/incomplete-profile-banner.tsx', 'IncompleteProfileBanner'],
  ['components/auth/unverified-email-banner.tsx', 'UnverifiedEmailBanner'],
  ['components/admin/impersonation-banner.tsx', 'ImpersonationBanner'],
  ['components/shared/birthday-celebration.tsx', 'ReadyBirthdayCelebration'],
  ['components/shared/live-chat-request-watcher.tsx', 'LiveChatRequestWatcher'],
  ['components/blog/blog-for-you-banner.tsx', 'BlogForYouBanner'],
  ['components/shared/derma-live-voice-picker.tsx', 'DermaLiveVoicePicker'],
  ['components/shared/derma-inline-live-chat.tsx', 'InlineLiveFeed'],
  ['components/shared/derma-inline-live-chat.tsx', 'InlineLiveHeaderControls'],
  ['components/shared/derma-inline-live-chat.tsx', 'InlineLeaveFeedbackScreen'],
  ['components/shared/derma-inline-live-chat.tsx', 'GuestHandoffCard'],
  ['components/celebrations/celebration-locked.tsx', 'CelebrationLocked'],
]) {
  test(`${name} blocks its complete rendered root`, () => {
    const roots = component(path, name)
    assert.equal(roots.length, 1)
    assertBlocked(roots[0], name)
  })
}

test('live chat options block both sibling roots, including the dismiss target', () => {
  const [root] = component('components/shared/derma-inline-live-chat.tsx', 'InlineLiveOptionsPopup')
  assert.ok(ts.isJsxFragment(root))
  const siblings = root.children.filter((node) => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node))
  assert.equal(siblings.length, 2)
  siblings.forEach((node) => assertBlocked(node, 'live chat options sibling'))
})

test('celebration story blocks both active and finished screens inside MotionConfig', () => {
  const roots = component('components/celebrations/celebration-wrapped.tsx', 'CelebrationWrapped')
  assert.equal(roots.length, 2, 'active and finished story branches')
  for (const root of roots) {
    assert.equal(opening(root).tagName.getText(), 'MotionConfig')
    assert.ok(ts.isJsxElement(root))
    const children = root.children.filter(ts.isJsxElement)
    assert.equal(children.length, 1)
    assertBlocked(children[0], 'celebration screen')
  }
})

test('floating/page chat shell and its out-of-shell siblings block entire surfaces', () => {
  const [root] = component('components/shared/derma-ai.tsx', 'ReadyDermaAI')
  assert.ok(ts.isJsxFragment(root))
  const candidates: ts.JsxElement[] = []
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node)) candidates.push(node)
    ts.forEachChild(node, visit)
  }
  visit(root)
  const panel = candidates.filter((node) => node.openingElement.attributes.properties.some((attribute) =>
    ts.isJsxAttribute(attribute) && attribute.name.getText() === 'className'
      && attribute.initializer && ts.isJsxExpression(attribute.initializer)
      && attribute.initializer.expression && ts.isConditionalExpression(attribute.initializer.expression)
      && attribute.initializer.expression.condition.getText() === 'isPageMode'))
  assert.equal(panel.length, 1)
  assertBlocked(panel[0], 'shared floating/page panel (including hidden mounted state)')
  const launcher = candidates.filter((node) => node.openingElement.tagName.getText() === 'button'
    && node.openingElement.attributes.properties.some((attribute) =>
      ts.isJsxAttribute(attribute) && attribute.name.getText() === 'ref'
      && attribute.initializer?.getText() === '{buttonRef}'))
  assert.equal(launcher.length, 1)
  assertBlocked(launcher[0], 'legacy chat launcher')
  // The independent picker is asserted separately above; blocking the panel
  // alone cannot protect this sibling.
  assert.ok(root.children.some((node) => ts.isJsxSelfClosingElement(node)
    && node.tagName.getText() === 'DermaLiveVoicePicker'))
})

test('lazy public launcher blocks representative identity and unread badge together', () => {
  const [root] = component('components/shared/derma-ai-mount.tsx', 'DermaAIMount')
  assert.ok(ts.isJsxFragment(root))
  const buttons: ts.JsxElement[] = []
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'button') buttons.push(node)
    ts.forEachChild(node, visit)
  }
  visit(root)
  assert.equal(buttons.length, 1)
  assertBlocked(buttons[0], 'launcher with live representative and unread count')
})

const Empty = () => null
const Link = ({ children, ...props }: any) => React.createElement('a', props, children)
const shared = {
  react: React,
  'react/jsx-runtime': jsx,
  'lucide-react': new Proxy({}, { get: () => Empty }),
  'next/link': { default: Link },
  'next/image': { default: Empty },
}

for (const [name, path, user, sentinel] of [
  ['IncompleteProfileBanner', 'components/auth/incomplete-profile-banner.tsx', { needsProfileCompletion: true }, 'Complete profile'],
  ['UnverifiedEmailBanner', 'components/auth/unverified-email-banner.tsx', { email: 'private@example.test' }, 'private@example.test'],
] as const) {
  for (const visible of [true, false]) {
    test(`${name} preserves ${visible ? 'visible private content and controls under one blocked root' : 'hidden gating'}`, () => {
      const exports = load(path, {
        ...shared,
        'next/navigation': { usePathname: () => '/' },
        '@/hooks/use-auth': { useAuth: () => ({ user: visible ? user : null, isLoading: false }) },
        '@/lib/logout': { logoutAndRedirect() {} },
        '@/lib/auth-onboarding': {
          shouldPromptEmailVerification: (value: unknown) => Boolean(value),
          getVisibleEmail: (value: any) => value?.email,
        },
      })
      const root = exports[name]()
      if (!visible) return assert.equal(root, null)
      assert.equal(root.props['data-replay-block'], '')
      const html = renderToStaticMarkup(root)
      assert.ok(html.includes(sentinel))
      assert.match(html, /<a /, 'existing action still renders')
      assert.match(html, /^<div data-replay-block=""/, 'block belongs to outermost DOM node')
    })
  }
}

for (const isLoggedIn of [true, false]) {
  test(`public blog personalized banner ${isLoggedIn ? 'blocks name, skin profile and link as one unit' : 'stays absent for guests'}`, () => {
    const { BlogForYouBanner } = load('components/blog/blog-for-you-banner.tsx', {
      ...shared,
      swr: { default: () => ({ data: {
        isLoggedIn, firstName: 'Private Reader', greeting: 'Welcome back',
        skinType: 'Sensitive', concerns: ['Private concern'],
      } }) },
    })
    const root = BlogForYouBanner()
    if (!isLoggedIn) return assert.equal(root, null)
    assert.equal(root.props['data-replay-block'], '')
    const html = renderToStaticMarkup(root)
    assert.match(html, /^<a data-replay-block=""/)
    for (const value of ['Private Reader', 'sensitive', 'private concern', '/blog/for-you']) {
      assert.ok(html.includes(value), `existing personalized content missing: ${value}`)
    }
  })
}

for (const state of ['waiting', 'active', 'closed', 'guest', 'error', 'hidden'] as const) {
  test(`inline chat ${state} state keeps the entire feed inside one blocked root`, () => {
    const { InlineLiveFeed } = load('components/shared/derma-inline-live-chat.tsx', {
      ...shared,
      react: {
        ...React,
        useState: (initial: unknown) => [initial, () => {}],
        useMemo: (factory: () => unknown) => factory(),
        useCallback: (callback: unknown) => callback,
        useRef: (current: unknown) => ({ current }),
        useEffect() {},
      },
      '@/lib/avatar-utils': { isLocalAssetUrl: () => true },
      '@/lib/utils': { cn: (...values: unknown[]) => values.filter(Boolean).join(' ') },
      '@/lib/support-and-chat': {
        formatMessageDayLabel: () => 'Today',
        isDifferentCalendarDay: () => false,
        resolveSupportId: () => 'DS-PRIVATE-42',
      },
      '@/lib/visitor-telemetry': { formatChatTimestamp: () => '12:34' },
      '@/lib/live-chat-sound': {},
      './permissions-panel': {},
    })
    const hasSession = ['waiting', 'active', 'closed'].includes(state)
    const root = InlineLiveFeed({
      session: hasSession ? { id: 'private-session', status: state } : null,
      staff: { displayName: 'Private Representative', avatarUrl: '' },
      messages: hasSession ? [
        { id: 'staff', sender_role: 'staff', body: 'Private representative response', created_at: '2027-01-01T12:34:00Z' },
        { id: 'user', sender_role: 'user', body: 'Private health question', created_at: '2027-01-01T12:34:00Z' },
      ] : [],
      connecting: false,
      error: state === 'error' ? 'Private error detail' : null,
      guestFormOpen: state === 'guest',
      guestSubmitting: false,
      guestError: null,
      showRating: false,
      onClearError() {},
      onSubmitGuest: async () => true,
      onCancelGuest() {},
    })
    if (state === 'hidden') return assert.equal(root, null)
    assert.equal(root.props['data-replay-block'], '')
    const html = renderToStaticMarkup(root)
    assert.match(html, /^<div data-replay-block=""/)
    if (hasSession) {
      assert.ok(html.includes('Private health question'))
      assert.ok(html.includes('Private representative response'))
    }
    if (state === 'guest') assert.match(html, /<form data-replay-block=""/)
    if (state === 'error') assert.ok(html.includes('Private error detail'))
  })
}
