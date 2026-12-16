# Changelog

## 0.2.0

### Fixed
- **Authenticated proxies never worked with Stagehand's local browser**: 4.x throws "Authenticated local browser proxies are not supported yet", 3.x drops `username`/`password` (407 on every request). Every helper now starts a local credential-less forwarder (`proxy-chain`, new dependency) and gives Stagehand `http://127.0.0.1:<port>`.
- `targeting.city` with region `"any"` or empty is now rejected like a missing region.
- Compat workflow: the 3.x and latest legs open distinct issues; the keepalive step no longer fails the run.

### Changed (breaking for 0.1.x callers)
- `proxyhatLaunchOptions()` returns `{ launchOptions, close }`, `proxyhatLocalBrowser()` returns `{ browser, close }`, `proxyhatStagehandConfig()` returns `{ config, close }`. Call `close()` after `stagehand.close()`.
- `proxyhatProxy()` still returns the raw credentialed proxy; it is not usable by Stagehand directly.

### Added
- `startLocalForwarder()` / `LocalForwarder`; tests that run Stagehand 4.x's real launch validation and a CONNECT relay with `Proxy-Authorization`.


## 0.1.2

### Added
- Stagehand 4.x support: `proxyhatLocalBrowser()` and `proxyhatLaunchOptions()` feed `localBrowser.launch({ proxy })` (4.x removed `env` / `localBrowserLaunchOptions`). `proxyhatStagehandConfig()` remains the 3.x helper.
- `AGENTS.md`, "Parallel use" README section (one sid per worker), docs deep link, compat keepalive.

### Fixed
- Peer range was `>=2` (unverified); now `>=3 <5`.
- Sub-user auto-pick requires `lifecycle_status` active, skips provisioning/suspended, and treats a limit as binding only when `is_traffic_limited` (limit 0 = no traffic).
- `targeting.city` without `region` throws a clear error. README example fixed (california + los_angeles), 195+ countries.
