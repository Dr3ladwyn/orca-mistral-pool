import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from './pool.mjs'

const NOW = Date.parse('2026-12-03T12:00:00Z')
const vibe = (pct, budget = 100, reset = '2026-12-05T12:00:00Z') => ({
  vibe_budget: { usage_percentage: pct, initial_budget: budget, reset_at: reset, payg_enabled: false }
})
const acc = (name, budget) => ({ name, priority: 1, budget })

test('vibe and studio keys of one org reporting the same budget count once', () => {
  const s = summarize([acc('mistral-hidden-vibe', vibe(40)), acc('mistral-hidden-studio', vibe(40))], NOW)
  assert.equal(s.rows.length, 1)
  assert.equal(s.text, 'Mistral 40%')
  assert.equal(s.tone, 'neutral')
  assert.equal(s.tooltip, 'hidden: vibe 40% · resets Dec 5')
})

test('pool % is weighted by initial_budget', () => {
  const s = summarize([acc('mistral-hidden-vibe', vibe(100, 150)), acc('mistral-pluggi-vibe', vibe(0, 50))], NOW)
  assert.equal(s.text, 'Mistral 75%')
  assert.equal(s.tone, 'neutral')
})

test('every vibe org exhausted is danger', () => {
  const s = summarize([acc('mistral-hidden-vibe', vibe(100, 1000)), acc('mistral-pluggi-vibe', vibe(100, 1))], NOW)
  assert.equal(s.tone, 'danger')
})

test('partial errors warn and list the failing account', () => {
  const s = summarize([acc('mistral-hidden-vibe', vibe(10)), { name: 'mistral-pluggi-studio', priority: 1, error: 'HTTP 403' }], NOW)
  assert.equal(s.text, 'Mistral 10%')
  assert.equal(s.tone, 'warning')
  assert.match(s.tooltip, /; pluggi-studio: HTTP 403$/)
  assert.deepEqual(s.rows.at(-1), { org: 'pluggi-studio', error: 'HTTP 403' })
})

test('windows with initial_budget <= 0 are ignored', () => {
  const s = summarize([acc('mistral-hidden-vibe', vibe(30)), acc('mistral-pluggi-vibe', vibe(100, 0))], NOW)
  assert.equal(s.text, 'Mistral 30%')
  assert.equal(s.rows.length, 1)
})

test('without vibe windows the tightest generic *_budget window is shown', () => {
  const s = summarize([
    acc('mistral-admin-studio', { api_budget: { usage_percentage: 82.4, initial_budget: 20, reset_at: '2026-12-01T00:00:00Z' } }),
    acc('mistral-pluggi-studio', { api_budget: { usage_percentage: 12, initial_budget: 20 } })
  ], NOW)
  assert.equal(s.text, 'Mistral 82%')
  assert.equal(s.tone, 'warning')
  assert.equal(s.tooltip, 'admin: api 82%; pluggi: api 12%') // past reset_at is not shown
})

test('all accounts errored shows a dash', () => {
  const s = summarize([{ name: 'mistral-hidden-vibe', priority: 1, error: 'timeout' }], NOW)
  assert.equal(s.text, 'Mistral —')
  assert.equal(s.tone, 'warning')
  assert.equal(s.tooltip, 'hidden-vibe: timeout')
})
