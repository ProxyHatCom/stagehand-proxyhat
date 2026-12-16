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

## Why a local forwarder

Stagehand's local browser cannot use ProxyHat's `username`/`password` directly: **4.x** throws *"Authenticated local browser proxies are not supported yet"* and **3.x** drops the credentials (every request would get a `407`). So this package starts a tiny local forwarder (via [`proxy-chain`](https://www.npmjs.com/package/proxy-chain)) on `127.0.0.1:<random port>` that adds the ProxyHat credentials, and hands Stagehand a credential-less `http://127.0.0.1:<port>` proxy. Close Stagehand first. On 4.x, also close the independently launched browser. Always call the returned **`close()`** last so the forwarder releases its port and Node can exit.

## Quick start (Stagehand 4.x)

Stagehand 4 replaced `new Stagehand({ env, localBrowserLaunchOptions })` with `Stagehand.create({ browser })`; the proxy goes into `localBrowser.launch({ proxy })`:

```ts
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatLocalBrowser } from "stagehand-proxyhat";

const { browser, close } = await proxyhatLocalBrowser(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
  { headless: true },
);
try {
  const stagehand = await Stagehand.create({ browser, model: { modelName: "openai/gpt-4o" } });
  try {
    const [page] = await browser.context.pages();
    await page.goto("https://httpbin.org/ip");
    console.log(await page.locator("body").textContent());
  } finally {
    await stagehand.close();
  }
} finally {
  try {
    await browser.close();
  } finally {
    await close();
  }
}
```

Prefer to call `localBrowser.launch` yourself? `const { launchOptions, close } = await proxyhatLaunchOptions({ apiKey, targeting }, baseOptions)` returns the launch options with a credential-less `proxy` set.

## Quick start (Stagehand 3.x)

```ts
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatStagehandConfig } from "stagehand-proxyhat";

// An API key auto-selects an active residential sub-user. `env` defaults to
// "LOCAL"; your own Stagehand config (model, systemPrompt, …) is preserved.
const { config, close } = await proxyhatStagehandConfig(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
  { model: "openai/gpt-4o" },
);

const stagehand = new Stagehand(config);
await stagehand.init();

const page = stagehand.context.pages()[0];
await page.goto("https://httpbin.org/ip"); // exits from a US residential IP

await stagehand.close();
await close(); // stop the local forwarder
```

Get an API key at [proxyhat.com](https://proxyhat.com?utm_source=github&utm_medium=readme&utm_campaign=stagehand).

## Where the proxy lands

On **4.x** the proxy goes into `localBrowser.launch({ proxy })`, on **3.x** into **`localBrowserLaunchOptions.proxy`**. In both cases it is the credential-less local forwarder (`{ server: "http://127.0.0.1:<port>", bypass? }`). `proxyhatStagehandConfig` returns `{ config, close }` — a full Stagehand constructor config (3.x) — and `proxyhatLaunchOptions` / `proxyhatLocalBrowser` return `{ launchOptions | browser, close }`. `startLocalForwarder(proxy)` is the low-level piece if you want to manage it yourself.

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
const { config, close } = await proxyhatStagehandConfig({
  apiKey: process.env.PROXYHAT_API_KEY,
  protocol: "http", // the default; "socks5" is accepted for the upstream hop
  targeting: {
    country: "us",      // ISO code or "any" (default)
    region: "california",
    city: "los_angeles",
    filter: "high",     // AI IP-quality tier
  },
  stickyTtl: "30m",     // sticky-session lifetime (default "30m")
});
```

`city` is only valid together with `region` (region `"any"` or empty counts as missing); the package throws otherwise.

### Sticky IP per agent session

By default this package pins **each Stagehand instance to one ProxyHat residential IP**: a fresh sticky id is minted per call, so every request the agent makes during its session keeps that same IP, like a real user. Close the browser and the IP is dropped. Build a second Stagehand instance and it gets its own distinct pinned IP.

Want a fresh IP on **every** request instead? Turn stickiness off — the gateway rotates the exit IP per connection:

```ts
const { config, close } = await proxyhatStagehandConfig({ apiKey, sticky: false });
```

## Build the pieces yourself

`proxyhatProxy` returns the raw **credentialed** gateway proxy (`{ server, username, password }`). Don't give that to Stagehand directly (see above); start a forwarder for it and use the credential-less result:

```ts
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatProxy, startLocalForwarder } from "stagehand-proxyhat";

const upstream = await proxyhatProxy({ apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } });
const fwd = await startLocalForwarder(upstream);

const stagehand = new Stagehand({
  env: "LOCAL",
  model: "openai/gpt-4o",
  localBrowserLaunchOptions: { headless: false, proxy: fwd.proxy },
});
await stagehand.init();
// ...
await stagehand.close();
await fwd.close();
```

Fully offline and synchronous once you have credentials:

```ts
import { buildStagehandProxy, resolveCredentials } from "stagehand-proxyhat";

const credentials = await resolveCredentials({ apiKey: process.env.PROXYHAT_API_KEY });
const proxy = buildStagehandProxy(credentials, { targeting: { country: "us" } });
// -> { server: "http://gate.proxyhat.com:8080", username: "…-country-us-sid-…-ttl-30m", password: "…" }
```

## Parallel use

A sticky session id (`sid`) pins one IP, and a single sid saturates at about 4-5 parallel tunnels. Create one proxy / browser per parallel worker — every `proxyhatProxy()`, `proxyhatLaunchOptions()`, `proxyhatLocalBrowser()` or `proxyhatStagehandConfig()` call mints a fresh sid (and its own forwarder), so don't reuse one result across many workers. For search/scraping at volume use `sticky: false` (rotating IP).

## How it works

`proxyhatProxy` (and the helpers built on it) resolves your gateway credentials once (via the official [`proxyhat`](https://www.npmjs.com/package/proxyhat) SDK) and builds the gateway proxy: `server` points at the ProxyHat gateway (`gate.proxyhat.com:8080` for HTTP, `:1080` for SOCKS5) and `username` carries the targeting grammar. With stickiness on it mints a `sid`/`ttl` so the session keeps one pinned IP; with `sticky: false` it omits the `sid` so the gateway hands out a fresh residential IP per connection. A local `proxy-chain` forwarder then relays Chromium's traffic to that gateway with the `Proxy-Authorization` header. Chromium speaks HTTP to the forwarder, so use `protocol: "http"` (the default); SOCKS5 is only the upstream hop.

## More

Full gateway grammar and targeting codes: [docs.proxyhat.com/connecting](https://docs.proxyhat.com/connecting).

## License

MIT © [ProxyHat](https://proxyhat.com)
