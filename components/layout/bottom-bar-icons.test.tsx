import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  AccountBarIcon,
  BookBarIcon,
  HomeBarIcon,
  SearchBarIcon,
  ServicesBarIcon,
} from './bottom-bar-icons'

// The test runner compiles JSX to React.createElement.
Object.assign(globalThis, { React })

const tabs = {
  Home: HomeBarIcon,
  Services: ServicesBarIcon,
  Book: BookBarIcon,
  'Sign in': AccountBarIcon,
}
const drawings = Object.entries(tabs).map(([name, Icon]) => ({
  name,
  idle: renderToStaticMarkup(<Icon />),
  selected: renderToStaticMarkup(<Icon active />),
}))

const paths = (svg: string) => [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1])

test('the four tabs are one set: same grid, same size, same row height', () => {
  for (const { name, idle, selected } of drawings) {
    for (const svg of [idle, selected]) {
      assert.match(svg, /viewBox="0 0 28 28" width="28" height="28" class="-my-0.5"/, name)
      assert.match(svg, /aria-hidden="true"/, name)
    }
  }
})

test('every shape stays inside the grid', () => {
  for (const { name, idle, selected } of drawings) {
    for (const d of [...paths(idle), ...paths(selected)]) {
      assert.match(d, /^[MLHCQZ\d. ]+$/, `${name} uses absolute, positive coordinates`)
      for (const n of d.match(/\d*\.?\d+/g) ?? []) assert.ok(Number(n) <= 28, `${name}: ${n}`)
    }
  }
})

test('a tab is layered until selected, then solid', () => {
  for (const { name, idle, selected } of drawings) {
    assert.match(idle, /opacity="0.45"/, name)
    assert.doesNotMatch(selected, /opacity/, name)
  }
})

test('the door and the tick are cut out of the solid shapes', () => {
  const holes = { Home: 1, Book: 2 }
  for (const [name, count] of Object.entries(holes)) {
    const { idle, selected } = drawings.find((d) => d.name === name)!
    const [, wall, detail] = paths(idle)
    assert.equal(detail.match(/M/g)?.length, count)
    assert.equal(paths(selected)[1], wall + detail)
    assert.match(selected, /fill-rule="evenodd"/)
  }
})

test('only the bar colour is used: no fixed colours, shadows, gradients or ids', () => {
  for (const { name, idle, selected } of drawings) {
    assert.match(idle, /fill="currentColor"/, name)
    assert.doesNotMatch(idle + selected, /#[0-9a-f]{3,6}|filter|gradient|url\(| id=/i, name)
  }
})

test('Sign in is a person: one head over the robe', () => {
  const { idle, selected } = drawings[3]
  for (const svg of [idle, selected]) assert.equal(svg.match(/<circle/g)?.length, 1)
})

test('Search keeps its 24px outline', () => {
  const search = renderToStaticMarkup(<SearchBarIcon />)
  assert.match(search, /viewBox="0 0 24 24" width="24" height="24"/)
  assert.match(search, /fill="none" stroke="currentColor" stroke-width="2.25"/)
})

test('the bar keeps its words, and each icon follows its own tab', () => {
  const nav = readFileSync('components/layout/mobile-nav.tsx', 'utf8')
  for (const [icon, tab, label] of [
    ['HomeBarIcon', 'home', 'Home'],
    ['ServicesBarIcon', 'services', 'Services'],
    ['BookBarIcon', 'book', 'Book'],
    ['AccountBarIcon', 'account', 'Sign in'],
  ]) {
    assert.match(
      nav,
      new RegExp(
        `<${icon} active=\\{activeTab === '${tab}'\\} />\\s*<span className=\\{BAR_LABEL\\}>${label}</span>`,
      ),
    )
  }
})
