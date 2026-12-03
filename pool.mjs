// Pure summary of GET /v1/mistral/budget `accounts`; no Orca, no network.

const fmtDay = (iso, now) => {
  const t = Date.parse(iso)
  return t > now ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null
}

export function summarize(accounts, now) {
  const orgs = new Map() // org -> Map(window -> row)
  const errors = []
  for (const a of accounts) {
    const short = a.name.replace(/^mistral-/, '')
    if (a.error) {
      errors.push({ org: short, error: a.error })
      continue
    }
    const org = a.name.replace(/#\d+$/, '').match(/^mistral-(.+)-[^-]+$/)?.[1] ?? a.name
    if (!orgs.has(org)) orgs.set(org, new Map())
    const windows = orgs.get(org)
    for (const [k, b] of Object.entries(a.budget ?? {})) {
      if (!k.endsWith('_budget') || !(b?.initial_budget > 0)) continue
      const window = k.slice(0, -'_budget'.length)
      const pct = Number(b.usage_percentage) || 0
      const prev = windows.get(window)
      if (!prev || pct > prev.pct) windows.set(window, { org, window, pct, budget: b.initial_budget, resetAt: b.reset_at ?? null })
    }
  }

  const rows = [...orgs.values()].flatMap((w) => [...w.values()])
  const vibe = rows.filter((r) => r.window === 'vibe')
  let nn = null
  if (vibe.length) nn = Math.round(vibe.reduce((s, r) => s + r.pct * r.budget, 0) / vibe.reduce((s, r) => s + r.budget, 0))
  else if (rows.length) nn = Math.round(Math.max(...rows.map((r) => r.pct)))
  // Every vibe org at >= 100% implies nn >= 100, so the nn threshold covers it.
  const tone = nn >= 95 ? 'danger' : nn >= 80 || errors.length ? 'warning' : 'neutral'

  // Orca's status-bar tooltip collapses newlines, so lines are joined with "; ".
  const lines = [...orgs].filter(([, w]) => w.size).map(([org, w]) =>
    `${org}: ` +
    [...w.values()].map((r) => {
      const day = r.resetAt && fmtDay(r.resetAt, now)
      return `${r.window} ${Math.round(r.pct)}%${day ? ` · resets ${day}` : ''}`
    }).join(', ')
  )
  for (const e of errors) lines.push(`${e.org}: ${e.error}`)

  return {
    text: nn === null ? 'Mistral —' : `Mistral ${nn}%`,
    tone,
    tooltip: lines.join('; ') || 'No Mistral budget reported',
    rows: [...rows, ...errors]
  }
}
