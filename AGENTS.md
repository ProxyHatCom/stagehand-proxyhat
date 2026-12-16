# AGENTS.md — stagehand-proxyhat

Routes Stagehand's local browser through ProxyHat residential proxies. Stagehand refuses/drops proxy credentials (4.x throws "Authenticated local browser proxies are not supported yet", 3.x drops them → 407), so every helper starts a local credential-less forwarder (`proxy-chain`) and returns a `close()`. Stagehand 4.x: `proxyhatLocalBrowser()` / `proxyhatLaunchOptions()` → `{ browser | launchOptions, close }`, then `Stagehand.create({ browser })`. Stagehand 3.x: `proxyhatStagehandConfig()` → `{ config, close }`. `proxyhatProxy()` returns the raw credentialed `{server, username, password}` (not usable by Stagehand directly); `startLocalForwarder()` is the low-level piece.

- Install: `npm install stagehand-proxyhat` (peer `@browserbasehq/stagehand >=3 <5`).
- Env vars: `PROXYHAT_API_KEY` (auto-picks an active sub-user), `PROXYHAT_SUBUSER`, or `PROXYHAT_USERNAME` + `PROXYHAT_PASSWORD`.
- Gateway: `gate.proxyhat.com`, HTTP `8080`, SOCKS5 `1080`. Use socks5h:// where the client supports it (Chromium/Playwright/Puppeteer don't — use http://); here Chromium always talks http to the local forwarder. Targeting lives in the username (`-country-us-region-R-city-C-sid-<hex>-ttl-30m`).

Traps:
- Always call `close()` (after `stagehand.close()`), or the forwarder keeps Node alive.
- `targeting.city` needs `targeting.region` (e.g. california + los_angeles); the package throws otherwise (region `"any"`/empty counts as missing).
- Sticky by default: one sid per worker / parallel browser, one sid saturates at ~4-5 parallel tunnels. `sticky: false` rotates (use for search/scraping at volume).
- Traffic is decimal: 1 GB = 10^9 bytes. `traffic_limit: 0` with `is_traffic_limited` means no traffic, not unlimited; only `lifecycle_status: "active"` authenticates.
- The proxy only applies to a local browser, not Browserbase cloud.

Tests: `npm ci && npm run lint && npm test && npm run build`.

Docs: https://docs.proxyhat.com/connecting
