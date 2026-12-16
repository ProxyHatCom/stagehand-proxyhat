import {
  buildProxyUsername,
  PROXYHAT_GATEWAY,
  PROXYHAT_PORT_HTTP,
  PROXYHAT_PORT_SOCKS5,
  type ConnectionTargeting,
  type ProxyProtocol,
} from "proxyhat";

export interface ResolvedCredentials {
  /** Sub-user gateway login (`proxy_username`). */
  username: string;
  /** Sub-user gateway password (`proxy_password`). */
  password: string;
}

/**
 * A proxy settings object for Stagehand's local browser. Structurally identical
 * to the `proxy` field of Stagehand's `localBrowserLaunchOptions` (a Playwright
 * `LaunchOptions.proxy`), so it drops straight into a Stagehand config.
 */
export interface StagehandProxy {
  /** Gateway URL, e.g. `http://gate.proxyhat.com:8080` or `socks5://gate.proxyhat.com:1080`. */
  server: string;
  /** Gateway username carrying ProxyHat's targeting grammar. */
  username: string;
  /** Sub-user gateway password. */
  password: string;
  /** Optional comma-separated hosts that skip the proxy (Playwright/Stagehand `bypass`). */
  bypass?: string;
}

export interface ProxyHatProxyOptions {
  /** `http` (port 8080, default) or `socks5` (port 1080). */
  protocol?: ProxyProtocol;
  /** Targeting applied to the proxy (country / region / city / filter / sticky). */
  targeting?: ConnectionTargeting;
  /**
   * Pin one residential IP for the lifetime of the Stagehand instance (a ProxyHat
   * sticky session). Default `true`: a fresh sticky id is minted per call, so each
   * Stagehand agent session gets its own distinct exit IP that stays put until the
   * browser is closed — mirroring a real user's session. Set `false` for a rotating
   * IP: the gateway hands out a fresh IP per connection.
   */
  sticky?: boolean;
  /** Sticky TTL used when {@link sticky} is on and no explicit `sticky` is set in `targeting`. Default `"30m"`. */
  stickyTtl?: string;
  /** Comma-separated hosts to bypass the proxy for (passed through as Stagehand's `bypass`). */
  bypass?: string;
}

/**
 * Build a Stagehand local-browser proxy object from resolved gateway credentials
 * plus targeting. Pure and offline — no network, no browser.
 *
 * - **Sticky (default):** the username carries a fresh `sid`/`ttl`, so the
 *   Stagehand instance this proxy is attached to keeps one pinned residential IP
 *   for its agent session. Call it again to get a distinct pinned IP.
 * - **Rotating (`sticky: false`):** no `sid`, so the gateway rotates the exit IP
 *   on every connection the browser makes.
 */
export function buildStagehandProxy(
  credentials: ResolvedCredentials,
  options: ProxyHatProxyOptions = {},
): StagehandProxy {
  const region = options.targeting?.region?.trim().toLowerCase();
  if (options.targeting?.city && (!region || region === "any")) {
    throw new Error(
      "stagehand-proxyhat: targeting.city requires targeting.region (e.g. region: \"california\", city: \"los_angeles\"); " +
        "the gateway cannot resolve a city on its own (region \"any\" or empty counts as missing).",
    );
  }
  const sticky = options.sticky !== false;
  const base: ConnectionTargeting = { ...options.targeting };

  let targeting: ConnectionTargeting;
  if (sticky) {
    targeting = { ...base, sticky: base.sticky ?? options.stickyTtl ?? "30m" };
  } else {
    // Rotating: drop any inherited `sticky` so we never pin an IP here.
    const { sticky: _sticky, ...rotating } = base;
    targeting = rotating;
  }

  const protocol = options.protocol ?? "http";
  const port = protocol === "socks5" ? PROXYHAT_PORT_SOCKS5 : PROXYHAT_PORT_HTTP;

  const proxy: StagehandProxy = {
    server: `${protocol}://${PROXYHAT_GATEWAY}:${port}`,
    username: buildProxyUsername(credentials.username, targeting),
    password: credentials.password,
  };
  if (options.bypass) proxy.bypass = options.bypass;
  return proxy;
}
