import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from './pool.mjs'

const NOW = Date.parse('2026-12-03T12:00:00Z')
const win = (pct, budget = 100, reset = '2026-12-05T12:00:00Z') => ({
  usage_percentage: pct, initial_budget: budget, currency: 'EUR', reset_at: reset, payg_enabled: false
})
// The shape Mistral returns: per-type windows plus top-level fields for the key's own type.
const org = (vibe, api) => ({
  ...(vibe && { vibe_budget: vibe }),
  ...(api && { api_budget: api }),
  usage_percentage: 100, initial_budget: 25.5, currency: 'EUR', reset_at: '2027-01-01T00:00:00Z'
})
const acc = (name, budget) => ({ name, priority: 1, budget })

test('vibe and studio pools are summed across orgs separately, weighted by budget', () => {
  const s = summarize([
    acc('mistral-hidden-vibe', org(win(100, 150), win(50, 20))),
    acc('mistral-pluggi-vibe', org(win(0, 50), win(0, 20)))
  ], NOW)
  assert.equal(s.text, 'Mistral Vibe 75% · Studio 25%')
  assert.equal(s.tone, 'neutral')
  assert.equal(s.tooltip, 'Vibe pool 150/200 EUR, resets Dec 5; Studio pool 10/40 EUR, resets Dec 5; hidden: Vibe 100%, Studio 50%; pluggi: Vibe 0%, Studio 0%')
})

test('vibe and studio keys of one org reporting the same budgets count once', () => {
  const b = org(win(40), win(10))
  const s = summarize([acc('mistral-hidden-vibe', b), acc('mistral-hidden-studio', b)], NOW)
  assert.equal(s.text, 'Mistral Vibe 40% · Studio 10%')
  assert.deepEqual(s.rows.map((r) => `${r.org}/${r.window}`), ['All accounts/Vibe', 'All accounts/Studio', 'hidden/Vibe', 'hidden/Studio'])
})

test('one exhausted pool is danger even when the other has room', () => {
  const s = summarize([acc('mistral-hidden-studio', org(win(0), win(100))), acc('mistral-aferist-studio', org(win(0), win(100)))], NOW)
  assert.equal(s.text, 'Mistral Vibe 0% · Studio 100%')
  assert.equal(s.tone, 'danger')
})

test('partial errors warn and list the failing account', () => {
  const s = summarize([acc('mistral-hidden-vibe', org(win(10))), { name: 'mistral-pluggi-studio', priority: 1, error: 'HTTP 403' }], NOW)
  assert.equal(s.text, 'Mistral Vibe 10%')
  assert.equal(s.tone, 'warning')
  assert.match(s.tooltip, /; pluggi-studio: HTTP 403$/)
  assert.deepEqual(s.rows.at(-1), { org: 'pluggi-studio', error: 'HTTP 403' })
})

test('windows with initial_budget <= 0 are ignored and past resets are not shown', () => {
  const s = summarize([
    acc('mistral-hidden-vibe', org(win(30, 100, '2026-12-01T00:00:00Z'))),
    acc('mistral-pluggi-vibe', org(win(100, 0)))
  ], NOW)
  assert.equal(s.text, 'Mistral Vibe 30%')
  assert.equal(s.tooltip, 'Vibe pool 30/100 EUR; hidden: Vibe 30%')
})

test('an unknown *_budget type gets its own pool after Vibe and Studio', () => {
  const s = summarize([acc('mistral-admin-vibe', { ...org(win(10), win(20)), ocr_budget: win(30) })], NOW)
  assert.equal(s.text, 'Mistral Vibe 10% · Studio 20% · ocr 30%')
})

test('text and tooltip stay within the limits statusBar.update accepts', () => {
  const many = Array.from({ length: 12 }, (_, i) => acc(`mistral-org${i}-vibe`, org(win(i), win(i))))
  const s = summarize([...many, { name: 'mistral-x-studio', priority: 1, error: 'timeout' }], NOW)
  assert.ok(s.text.length <= 64)
  assert.equal(s.tooltip.length, 256)
  assert.ok(s.tooltip.endsWith('…'))
})

test('all accounts errored shows a dash', () => {
  const s = summarize([{ name: 'mistral-hidden-vibe', priority: 1, error: 'timeout' }], NOW)
  assert.equal(s.text, 'Mistral —')
  assert.equal(s.tone, 'warning')
  assert.equal(s.tooltip, 'hidden-vibe: timeout')
})
