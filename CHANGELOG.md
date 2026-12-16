# Changelog

## 0.1.2

### Added
- Stagehand 4.x support: `proxyhatLocalBrowser()` and `proxyhatLaunchOptions()` feed `localBrowser.launch({ proxy })` (4.x removed `env` / `localBrowserLaunchOptions`). `proxyhatStagehandConfig()` remains the 3.x helper.
- `AGENTS.md`, "Parallel use" README section (one sid per worker), docs deep link, compat keepalive.

### Fixed
- Peer range was `>=2` (unverified); now `>=3 <5`.
- Sub-user auto-pick requires `lifecycle_status` active, skips provisioning/suspended, and treats a limit as binding only when `is_traffic_limited` (limit 0 = no traffic).
- `targeting.city` without `region` throws a clear error. README example fixed (california + los_angeles), 195+ countries.
