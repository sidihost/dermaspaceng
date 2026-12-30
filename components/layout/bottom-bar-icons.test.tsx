import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AccountBarIcon } from './bottom-bar-icons'

// The test runner compiles JSX to React.createElement.
Object.assign(globalThis, { React })

const idle = renderToStaticMarkup(<AccountBarIcon />)
const selected = renderToStaticMarkup(<AccountBarIcon active />)

/** Every point a path passes through or is pulled towards, in grid units. */
function points(d: string) {
  const found: [number, number][] = []
  let x = 0
  let y = 0
  for (const [, command, args] of d.matchAll(/([MCcZ])([^A-Za-z]*)/g)) {
    const n = (args.match(/-?(?:\d+\.\d+|\.\d+|\d+)/g) ?? []).map(Number)
    const originX = () => (command === 'c' ? x : 0)
    const originY = () => (command === 'c' ? y : 0)
    for (let i = 0; i < n.length; i += command === 'M' ? 2 : 6) {
      const step = n.slice(i, i + (command === 'M' ? 2 : 6))
      const [ox, oy] = [originX(), originY()]
      for (let j = 0; j < step.length; j += 2) found.push([ox + step[j], oy + step[j + 1]])
      ;[x, y] = found[found.length - 1]
    }
  }
  return found
}

const wings = (svg: string) => [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => points(m[1]))

test('Sign in is a butterfly: four wings, not a person outline', () => {
  for (const svg of [idle, selected]) {
    assert.equal(wings(svg).length, 4)
    assert.doesNotMatch(svg, /<circle/)
  }
})

test('the butterfly is symmetrical and stays inside the 24 x 24 grid', () => {
  for (const svg of [idle, selected]) {
    const [upperLeft, upperRight, lowerLeft, lowerRight] = wings(svg)
    for (const [left, right] of [[upperLeft, upperRight], [lowerLeft, lowerRight]]) {
      assert.equal(left.length, right.length)
      left.forEach(([x, y], i) => {
        assert.ok(Math.abs(24 - x - right[i][0]) < 0.01, `x of point ${i}`)
        assert.ok(Math.abs(y - right[i][1]) < 0.01, `y of point ${i}`)
        assert.ok(x >= 0 && x <= 24 && y >= 0 && y <= 24)
      })
    }
  }
})

test('it is an outline until selected, then solid, in the bar colour', () => {
  assert.match(idle, /fill="none"/)
  assert.match(idle, /stroke="currentColor"/)
  assert.match(idle, /stroke-width="1.75"/)
  assert.match(selected, /fill="currentColor"/)
  assert.doesNotMatch(selected, /stroke/)
  assert.doesNotMatch(idle + selected, /#[0-9a-f]{3,6}|filter|gradient/i)
})

test('screen readers hear the button name, and the words stay "Sign in"', () => {
  assert.match(idle, /aria-hidden="true"/)
  const nav = readFileSync('components/layout/mobile-nav.tsx', 'utf8')
  assert.match(
    nav,
    /aria-label="Sign in"[\s\S]{0,120}<AccountBarIcon active=\{activeTab === 'account'\} \/>\s*<span className=\{BAR_LABEL\}>Sign in<\/span>/,
  )
})
