# Mistral Pool (Orca plugin)

Status bar item `Mistral NN%`: the budget-weighted Vibe usage of a CLIProxyAPI Mistral pool, read
from CLIProxyAPI `GET /v1/mistral/budget`. The tooltip lists each org's budgets and reset dates plus any
failing account. The item turns warning at 80% or on errors, danger at 95%. Clicking it refreshes
now; it also polls every `pollMinutes` (default 5). The **Mistral Pool** panel stores the key and
shows a per-org table.

## Requirements

- Orca >= 1.4.248 (desktop app).
- Network access to CLIProxyAPI (default `cliproxyUrl` is `http://100.110.67.83:8317`, a Tailscale address).
- A CLIProxy client API key (the same key that works for `/v1/models`).

## Install

Orca → Settings → Plugins → **Turn on plugins**, then install from Git with
`https://github.com/Dr3ladwyn/orca-mistral-pool`, or from a terminal:

```sh
orca plugin install Dr3ladwyn/orca-mistral-pool
```

Approve it (full-access worker; capabilities `settings:own`, `secrets:own`), open the **Mistral Pool**
panel, paste the key and press **Save**. The key is stored with Orca's plugin secrets (OS keyring),
never in settings. `orca plugin update` pulls new versions.

Change the URL or poll interval under Settings → Plugins → Mistral Pool.

## Endpoint contract

`GET /v1/mistral/budget` with `Authorization: Bearer <client key>` returns
`{"accounts":[{"name","priority","budget"}|{"name","priority","error"}]}`. `budget` is Mistral's raw
`/v1/billing/budget` object; every `*_budget` entry with `initial_budget > 0` becomes one window
(`vibe`, `api`). Accounts named `mistral-<org>-<kind>` are grouped per org.

## Tests

```sh
node --test '*.test.mjs'
```

Integration with Orca's native Usage meter waits for stablyai/orca#49381.
