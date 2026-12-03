// Pure summary of GET /v1/mistral/budget `accounts`; no Orca, no network.

// Mistral bills `vibe-*` calls to vibe_budget and `studio-*` (plain API) calls to api_budget.
const NAMES = { vibe: 'Vibe', api: 'Studio' }
const ORDER = ['Vibe', 'Studio']
// statusBar.update rejects longer values (Orca PLUGIN_STATUS_BAR_*_MAX_LENGTH).
const TEXT_MAX = 64
const TOOLTIP_MAX = 256

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const fmtDay = (iso, now) => {
  const t = Date.parse(iso)
  return t > now ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null
}
const rank = (w) => (ORDER.includes(w) ? ORDER.indexOf(w) : ORDER.length)

export function summarize(accounts, now) {
  const orgs = new Map() // org -> Map(window -> row)
  const errors = []
  for (const a of accounts) {
    if (a.error) {
      errors.push({ org: a.name.replace(/^mistral-/, ''), error: a.error })
      continue
    }
    // The Vibe and Studio keys of one org report the same org budgets, so rows are per org.
    const org = a.name.replace(/#\d+$/, '').match(/^mistral-(.+)-[^-]+$/)?.[1] ?? a.name
    if (!orgs.has(org)) orgs.set(org, new Map())
    const windows = orgs.get(org)
    for (const [k, b] of Object.entries(a.budget ?? {})) {
      if (!k.endsWith('_budget') || !(b?.initial_budget > 0)) continue
      const raw = k.slice(0, -'_budget'.length)
      const window = NAMES[raw] ?? raw
      const pct = Number(b.usage_percentage) || 0
      const prev = windows.get(window)
      if (!prev || pct > prev.pct) {
        windows.set(window, { org, window, pct, budget: b.initial_budget, currency: b.currency ?? '', resetAt: b.reset_at ?? null })
      }
    }
  }

  const perOrg = [...orgs].map(([org, w]) => [org, [...w.values()].sort((a, b) => rank(a.window) - rank(b.window))])
  const rows = perOrg.flatMap(([, r]) => r)
  const pools = new Map() // window -> pool of every org's budget of that type
  for (const r of rows) {
    const p = pools.get(r.window) ?? { org: 'All accounts', window: r.window, used: 0, budget: 0, currency: r.currency, resetAt: null }
    p.used += (r.pct * r.budget) / 100
    p.budget += r.budget
    if (r.resetAt && (!p.resetAt || Date.parse(r.resetAt) < Date.parse(p.resetAt))) p.resetAt = r.resetAt
    pools.set(r.window, p)
  }
  const totals = [...pools.values()]
    .sort((a, b) => rank(a.window) - rank(b.window) || a.window.localeCompare(b.window))
    .map((p) => ({ ...p, pct: (p.used / p.budget) * 100 }))

  const worst = Math.max(...totals.map((p) => p.pct))
  const tone = worst >= 95 ? 'danger' : worst >= 80 || errors.length ? 'warning' : 'neutral'
  const text = totals.length
    ? `Mistral ${totals.map((p) => `${p.window} ${Math.round(p.pct)}%`).join(' · ')}`
    : 'Mistral —'

  // Orca's status-bar tooltip collapses newlines, so lines are joined with "; ".
  const lines = totals.map((p) => {
    const day = p.resetAt && fmtDay(p.resetAt, now)
    return `${p.window} pool ${Math.round(p.used)}/${Math.round(p.budget)} ${p.currency}`.trim() + (day ? `, resets ${day}` : '')
  })
  for (const [org, r] of perOrg) {
    if (r.length) lines.push(`${org}: ${r.map((x) => `${x.window} ${Math.round(x.pct)}%`).join(', ')}`)
  }
  for (const e of errors) lines.push(`${e.org}: ${e.error}`)

  return {
    text: clip(text, TEXT_MAX),
    tone,
    tooltip: clip(lines.join('; ') || 'No Mistral budget reported', TOOLTIP_MAX),
    rows: [...totals, ...rows, ...errors]
  }
}
