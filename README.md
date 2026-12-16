# stagehand-proxyhat

Route [Stagehand](https://stagehand.dev)'s local browser through [ProxyHat](https://proxyhat.com?utm_source=github&utm_medium=readme&utm_campaign=stagehand) residential proxies — a pinned sticky IP per agent session, geo-targeting, and rotating IPs.

[![CI](https://github.com/ProxyHatCom/stagehand-proxyhat/actions/workflows/ci.yml/badge.svg)](https://github.com/ProxyHatCom/stagehand-proxyhat/actions/workflows/ci.yml)
[![Compatible with Stagehand latest](https://github.com/ProxyHatCom/stagehand-proxyhat/actions/workflows/compat.yml/badge.svg)](https://github.com/ProxyHatCom/stagehand-proxyhat/actions/workflows/compat.yml)
[![npm](https://img.shields.io/npm/v/stagehand-proxyhat)](https://www.npmjs.com/package/stagehand-proxyhat)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> [!TIP]
> **Recommended proxies — [ProxyHat](https://proxyhat.com?utm_source=github&utm_medium=readme&utm_campaign=stagehand&utm_content=callout) residential IPs.** Every feature in this package is tested end-to-end against ProxyHat and works great. First-class integration; also works with any proxy, or none.


## Why

[Stagehand](https://github.com/browserbase/stagehand) drives an AI agent over a browser (Playwright under the hood). When you run it **locally** (`env: "LOCAL"`), that browser goes out from your own datacenter IP — which gets your agent blocked, CAPTCHA'd, and rate-limited. This package plugs ProxyHat's residential IPs (50M+ across 195+ countries) into Stagehand's local browser through its first-class proxy option, and maps **each Stagehand instance to one pinned residential IP** for its whole agent session — mimicking a real user. No boilerplate.

## Install

```bash
npm install stagehand-proxyhat
```

`@browserbasehq/stagehand` is a peer dependency — bring your own version: **`>=3 <5`** (3.x and 4.x are both supported; tested on 3.7 and 4.5). Stagehand 2.x is no longer covered.

## Quick start (Stagehand 4.x)

Stagehand 4 replaced `new Stagehand({ env, localBrowserLaunchOptions })` with `Stagehand.create({ browser })`; the proxy goes into `localBrowser.launch({ proxy })`:

```ts
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatLocalBrowser } from "stagehand-proxyhat";

// An API key auto-selects an active residential sub-user.
const browser = await proxyhatLocalBrowser(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
  { headless: true }, // any other localBrowser.launch() option
);
const stagehand = await Stagehand.create({ browser, model: "openai/gpt-4o" });
```

Prefer to call `localBrowser.launch` yourself? `await proxyhatLaunchOptions({ apiKey, targeting })` returns the launch options with `proxy` set.

## Quick start (Stagehand 3.x)

```ts
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatStagehandConfig } from "stagehand-proxyhat";

// An API key auto-selects an active residential sub-user. `env` defaults to
// "LOCAL"; your own Stagehand config (model, systemPrompt, …) is preserved.
const config = await proxyhatStagehandConfig(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
  { model: "openai/gpt-4o" },
);

const stagehand = new Stagehand(config);
await stagehand.init();

const page = stagehand.context.pages()[0];
await page.goto("https://httpbin.org/ip"); // exits from a US residential IP
```

Get an API key at [proxyhat.com](https://proxyhat.com?utm_source=github&utm_medium=readme&utm_campaign=stagehand).

## Where the proxy lands

Stagehand's local browser reads a Playwright-shaped `{ server, username, password, bypass }` proxy: on **4.x** from `localBrowser.launch({ proxy })`, on **3.x** from **`localBrowserLaunchOptions.proxy`**. The 3.x helper below is `proxyhatStagehandConfig`; on 4.x use `proxyhatLocalBrowser` / `proxyhatLaunchOptions`. `proxyhatStagehandConfig` returns a full Stagehand constructor config (3.x `V3Options`) with that field filled in; `proxyhatProxy` returns just the proxy object if you'd rather set it yourself.

> The proxy only applies to `env: "LOCAL"`. In `env: "BROWSERBASE"` the browser runs in Browserbase's cloud and proxies are configured there instead — `proxyhatStagehandConfig` preserves whatever `env` you pass but the proxy field is only honoured locally.

## Credentials

Pass them explicitly or via environment variables — options win over env:

| Option | Env var | Notes |
|---|---|---|
| `apiKey` | `PROXYHAT_API_KEY` | Auto-selects an active sub-user with remaining traffic |
| `subUser` | `PROXYHAT_SUBUSER` | Pick a specific sub-user by uuid or name (with an API key) |
| `username` | `PROXYHAT_USERNAME` | Explicit gateway `proxy_username` (skips the API) |
| `password` | `PROXYHAT_PASSWORD` | Explicit gateway `proxy_password` |

## Targeting

```ts
const config = await proxyhatStagehandConfig({
  apiKey: process.env.PROXYHAT_API_KEY,
  protocol: "http", // or "socks5"
  targeting: {
    country: "us",      // ISO code or "any" (default)
    region: "california",
    city: "los_angeles",
    filter: "high",     // AI IP-quality tier
  },
  stickyTtl: "30m",     // sticky-session lifetime (default "30m")
});
```

`city` is only valid together with `region`; the package throws otherwise.

### Sticky IP per agent session

By default this package pins **each Stagehand instance to one ProxyHat residential IP**: a fresh sticky id is minted per call, so every request the agent makes during its session keeps that same IP, like a real user. Close the browser and the IP is dropped. Build a second Stagehand instance and it gets its own distinct pinned IP.

Want a fresh IP on **every** request instead? Turn stickiness off — the gateway rotates the exit IP per connection:

```ts
const config = await proxyhatStagehandConfig({ apiKey, sticky: false });
```

## Build the proxy object yourself

Already have a Stagehand config? Use `proxyhatProxy` for just the proxy object and drop it into `localBrowserLaunchOptions.proxy`:

```ts
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatProxy } from "stagehand-proxyhat";

const proxy = await proxyhatProxy({ apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } });

const stagehand = new Stagehand({
  env: "LOCAL",
  model: "openai/gpt-4o",
  localBrowserLaunchOptions: { headless: false, proxy },
});
await stagehand.init();
```

Fully offline and synchronous once you have credentials:

```ts
import { buildStagehandProxy, resolveCredentials } from "stagehand-proxyhat";

const credentials = await resolveCredentials({ apiKey: process.env.PROXYHAT_API_KEY });
const proxy = buildStagehandProxy(credentials, { targeting: { country: "us" } });
// -> { server: "http://gate.proxyhat.com:8080", username: "…-country-us-sid-…-ttl-30m", password: "…" }
```

## Parallel use

A sticky session id (`sid`) pins one IP, and a single sid saturates at about 4-5 parallel tunnels. Create one proxy / browser per parallel worker — every `proxyhatProxy()`, `proxyhatLocalBrowser()` or `proxyhatStagehandConfig()` call mints a fresh sid, so don't reuse one proxy object across many workers. For search/scraping at volume use `sticky: false` (rotating IP).

## How it works

`proxyhatProxy` (and `proxyhatStagehandConfig`) resolves your gateway credentials once (via the official [`proxyhat`](https://www.npmjs.com/package/proxyhat) SDK), then builds the proxy object Stagehand's local browser expects: `server` points at the ProxyHat gateway (`gate.proxyhat.com:8080` for HTTP, `:1080` for SOCKS5) and `username` carries the targeting grammar. With stickiness on it mints a `sid`/`ttl` so the session keeps one pinned IP; with `sticky: false` it omits the `sid` so the gateway hands out a fresh residential IP per connection.

## More

Full gateway grammar and targeting codes: [docs.proxyhat.com/connecting](https://docs.proxyhat.com/connecting).

## License

MIT © [ProxyHat](https://proxyhat.com)
