# AGENTS.md — stagehand-proxyhat

Routes Stagehand's local browser through ProxyHat residential proxies. Stagehand 4.x: `proxyhatLocalBrowser()` / `proxyhatLaunchOptions()` feed `localBrowser.launch({ proxy })`, then `Stagehand.create({ browser })`. Stagehand 3.x: `proxyhatStagehandConfig()` fills `localBrowserLaunchOptions.proxy`. `proxyhatProxy()` returns just `{server, username, password}`.

- Install: `npm install stagehand-proxyhat` (peer `@browserbasehq/stagehand >=3 <5`).
- Env vars: `PROXYHAT_API_KEY` (auto-picks an active sub-user), `PROXYHAT_SUBUSER`, or `PROXYHAT_USERNAME` + `PROXYHAT_PASSWORD`.
- Gateway: `gate.proxyhat.com`, HTTP `8080`, SOCKS5 `1080` (`protocol: "socks5"`). Targeting lives in the username (`-country-us-region-R-city-C-sid-<hex>-ttl-30m`).

Traps:
- `targeting.city` needs `targeting.region` (e.g. california + los_angeles); the package throws otherwise.
- Sticky by default: one sid per worker / parallel browser, one sid saturates at ~4-5 parallel tunnels. `sticky: false` rotates (use for search/scraping at volume).
- Traffic is decimal: 1 GB = 10^9 bytes. `traffic_limit: 0` with `is_traffic_limited` means no traffic, not unlimited; only `lifecycle_status: "active"` authenticates.
- The proxy only applies to a local browser, not Browserbase cloud.

Tests: `npm ci && npm run lint && npm test && npm run build`.

Docs: https://docs.proxyhat.com/connecting
