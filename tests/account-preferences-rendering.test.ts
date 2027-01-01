import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { renderToString } from 'react-dom/server'
import ts from 'typescript'

const providerSource = readFileSync('components/auth/account-preferences-provider.tsx', 'utf8')
type AuthFixture = { user: { id: string } | null; isLoading: boolean }
type Preferences = { ready: boolean; accountId: string | null }
type ProviderModule = {
  AccountPreferencesProvider: React.ComponentType<{ children: React.ReactNode }>
  useAccountPreferences?: () => Preferences
  AccountPreferenceBoundary?: React.ComponentType<{ children: React.ReactNode }>
}

function renderProvider(auth: AuthFixture) {
  const module = { exports: {} as ProviderModule }
  const storageCalls: string[] = []
  const keyedPageAncestors: unknown[] = []
  const page = React.createElement('section', null,
    React.createElement('h1', null, 'Account settings'),
    React.createElement('input', { name: 'displayName', defaultValue: 'Unsubmitted draft' }),
  )
  function containsPage(node: React.ReactNode): boolean {
    if (node === page) return true
    if (Array.isArray(node)) return node.some(containsPage)
    return React.isValidElement<{ children?: React.ReactNode }>(node)
      && containsPage(node.props.children)
  }
  // Observe keys on ancestors of the actual page, not keys on unrelated widgets.
  // SSR cannot exercise reconciliation, but an identity key here guarantees a
  // whole-page remount when the account changes (and loses unsaved input).
  function observe(factory: typeof jsxRuntime.jsx): typeof jsxRuntime.jsx {
    return (type, props, key) => {
      const children = (props as { children?: React.ReactNode } | null)?.children
      if (key != null && containsPage(children)) keyedPageAncestors.push(key)
      return factory(type, props, key)
    }
  }
  const dependencies: Record<string, unknown> = {
    react: React,
    'react/jsx-runtime': { ...jsxRuntime, jsx: observe(jsxRuntime.jsx), jsxs: observe(jsxRuntime.jsxs) },
    '@/hooks/use-auth': { useAuth: () => auth },
    '@/lib/account-preference-storage': {
      activateAccountPreferences: () => {
        storageCalls.push('activate')
        return new Promise<void>(() => {}) // Preferences deliberately never resolve.
      },
      deactivateAccountPreferences: () => { storageCalls.push('deactivate') },
      startAccountPreferenceSync: () => {
        storageCalls.push('start')
        return () => {}
      },
    },
  }
  const js = ts.transpileModule(providerSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText
  runInNewContext(js, {
    module, exports: module.exports,
    require: (name: string) => {
      assert.ok(name in dependencies, `unexpected dependency ${name}`)
      return dependencies[name]
    },
  })
  let preferences: Preferences | undefined
  function PreferenceProbe() {
    preferences = module.exports.useAccountPreferences?.()
    return null
  }
  const widget = React.createElement('aside', null, 'Account-only widget')
  const dependent = module.exports.AccountPreferenceBoundary
    ? React.createElement(module.exports.AccountPreferenceBoundary, null, widget)
    : widget
  const html = renderToString(React.createElement(module.exports.AccountPreferencesProvider, null,
    page, React.createElement(PreferenceProbe), dependent,
  ))
  return { html, preferences, storageCalls, keyedPageAncestors }
}

for (const { label, auth, ready, accountId } of [
  { label: 'signed in with preferences pending', auth: { user: { id: 'alice' }, isLoading: false }, ready: false, accountId: 'alice' },
  { label: 'signed in while auth is loading', auth: { user: { id: 'alice' }, isLoading: true }, ready: false, accountId: 'alice' },
  { label: 'auth loading before a user is available', auth: { user: null, isLoading: true }, ready: false, accountId: null },
  { label: 'resolved visitor', auth: { user: null, isLoading: false }, ready: true, accountId: null },
]) {
  test(`provider preserves page HTML on SSR: ${label}`, () => {
    const { html, preferences, storageCalls } = renderProvider(auth)
    assert.match(html, /<h1>Account settings<\/h1>/)
    assert.match(html, /<input\b[^>]*name="displayName"/)
    assert.match(html, /value="Unsubmitted draft"/)
    assert.doesNotMatch(html, /Loading your preferences/i)
    assert.doesNotMatch(html, /aria-busy="true"/)
    assert.equal(preferences?.ready, ready, 'readiness is exposed without blocking the page')
    assert.equal(preferences?.accountId, accountId)
    assert.deepEqual(storageCalls, [], 'SSR must not activate browser storage or start synchronization')
  })
}

test('account identity does not key the ancestor containing the whole page', () => {
  for (const user of [null, { id: 'alice' }, { id: 'bob' }]) {
    const { keyedPageAncestors } = renderProvider({ user, isLoading: false })
    assert.deepEqual(keyedPageAncestors, [], 'identity keys would remount unrelated page state')
  }
})

test('only opted-in account widgets wait for preferences, not their page siblings', () => {
  const { html } = renderProvider({ user: { id: 'alice' }, isLoading: false })
  assert.match(html, /<h1>Account settings<\/h1>/)
  assert.doesNotMatch(html, /Account-only widget/)
})

test('resolved visitors retain their normal widget rendering', () => {
  const { html } = renderProvider({ user: null, isLoading: false })
  assert.match(html, /<h1>Account settings<\/h1>/)
  assert.match(html, /Account-only widget/)
})
