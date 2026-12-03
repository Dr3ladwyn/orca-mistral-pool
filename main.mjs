import { summarize } from './pool.mjs'

let timer
let last = { text: 'Mistral …', tone: 'neutral', tooltip: 'Loading', rows: [] }

const fail = (cause) => ({ text: 'Mistral —', tone: 'warning', tooltip: cause, rows: [] })

async function poll(orca, settings) {
  const { value: key } = await orca.host.call('secrets.get', { key: 'cliproxyKey' })
  if (!key) return { text: 'Mistral: add key', tone: 'warning', tooltip: 'Paste a CLIProxy client key in the Mistral Pool panel', rows: [] }
  let res
  try {
    res = await fetch(`${String(settings.cliproxyUrl).replace(/\/+$/, '')}/v1/mistral/budget`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15000)
    })
  } catch (e) {
    return fail(e?.name === 'TimeoutError' ? 'timeout: Tailscale?' : 'unreachable: Tailscale?')
  }
  if (res.status === 401) return fail('401: check key')
  if (!res.ok) return fail(`HTTP ${res.status}`)
  try {
    return summarize((await res.json()).accounts, Date.now())
  } catch {
    return fail('invalid response')
  }
}

export default async function activate(orca) {
  const refresh = async () => {
    clearTimeout(timer)
    const { settings } = await orca.host.call('settings.get', {})
    timer = setTimeout(() => refresh().catch((e) => orca.log(`refresh failed: ${e?.message}`)), (Number(settings.pollMinutes) || 5) * 60_000)
    last = await poll(orca, settings)
    const { text, tone, tooltip } = last
    await orca.host.call('statusBar.update', { id: 'mistral', text, icon: 'gauge', tone, tooltip })
    return last
  }
  orca.commands.register('refresh', refresh)
  orca.panels.handle('refresh', refresh)
  orca.panels.handle('status', () => last)
  refresh().catch((e) => orca.log(`refresh failed: ${e?.message}`))
}

export function deactivate() {
  clearTimeout(timer)
}
