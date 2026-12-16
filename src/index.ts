import { buildStagehandProxy, type StagehandProxy, type ProxyHatProxyOptions } from "./proxy.js";
import { resolveCredentials, type CredentialOptions } from "./resolve.js";
import { startLocalForwarder, type LocalForwarder } from "./forwarder.js";

export type { StagehandProxy, ProxyHatProxyOptions, ResolvedCredentials } from "./proxy.js";
export type { CredentialOptions } from "./resolve.js";
export { buildStagehandProxy } from "./proxy.js";
export { resolveCredentials } from "./resolve.js";
export { startLocalForwarder, type LocalForwarder } from "./forwarder.js";

/** Credentials + targeting for the ProxyHat gateway. */
export interface ProxyHatOptions extends CredentialOptions, ProxyHatProxyOptions {}

/**
 * The subset of a Stagehand constructor config ({@link https://docs.stagehand.dev
 * `ConstructorParams` / v3 `V3Options`}) this package reads and merges. A real
 * Stagehand config is structurally assignable to it, so you can pass one straight
 * through as `baseConfig` and get it back with `localBrowserLaunchOptions.proxy`
 * filled in — every other key (model, systemPrompt, verbose, env, …) preserved.
 */
export interface StagehandConfigLike {
  /** `"LOCAL"` runs a local browser (where the proxy applies); `"BROWSERBASE"` runs in the cloud. */
  env?: "LOCAL" | "BROWSERBASE";
  /** Local Chromium launch options — the proxy lands under `localBrowserLaunchOptions.proxy`. */
  localBrowserLaunchOptions?: Record<string, unknown>;
}

type ForwardedLaunchOptions<T> = Omit<T, "proxy"> & { proxy: LocalForwarder["proxy"] };

/** The config {@link proxyhatStagehandConfig} returns: `baseConfig` with the ProxyHat proxy merged in. */
export type ProxyhatStagehandConfig<T extends StagehandConfigLike> = Omit<
  T,
  "env" | "localBrowserLaunchOptions"
> & {
  env: "LOCAL" | "BROWSERBASE";
  localBrowserLaunchOptions: ForwardedLaunchOptions<NonNullable<T["localBrowserLaunchOptions"]>>;
};

/**
 * Resolve credentials and build the **credentialed** gateway proxy object
 * (`{ server, username, password }`).
 *
 * Stagehand's local browser cannot use it directly: 4.x throws "Authenticated local
 * browser proxies are not supported yet" and 3.x drops the credentials. Use
 * {@link proxyhatLaunchOptions}, {@link proxyhatLocalBrowser} or
 * {@link proxyhatStagehandConfig}, which put a local credential-less forwarder in
 * between. This function is for tools that do accept credentials.
 *
 * By default the proxy is a pinned **sticky** residential IP for the session; pass
 * `sticky: false` for a fresh rotating IP per connection.
 */
export async function proxyhatProxy(options: ProxyHatOptions = {}): Promise<StagehandProxy> {
  const credentials = await resolveCredentials(options);
  return buildStagehandProxy(credentials, options);
}

/** Result of {@link proxyhatLaunchOptions}: launch options plus the forwarder cleanup. */
export interface ProxyhatLaunchOptions<T> {
  /** Pass to `localBrowser.launch()` (4.x) or `localBrowserLaunchOptions` (3.x). `proxy` is credential-less. */
  launchOptions: ForwardedLaunchOptions<T>;
  /** Stop the local forwarder. Call after the browser / Stagehand is closed. */
  close(): Promise<void>;
}

async function startForwarded(options: ProxyHatOptions): Promise<LocalForwarder> {
  return startLocalForwarder(await proxyhatProxy(options));
}

/**
 * Build Stagehand local-browser launch options (your own `baseOptions` plus a
 * credential-less `proxy` pointing at a local forwarder that authenticates to
 * ProxyHat). Works on 3.x (`localBrowserLaunchOptions`) and 4.x (`localBrowser.launch`).
 * **Always call `close()`** when done, or the forwarder keeps the process alive.
 *
 * ```ts
 * const { launchOptions, close } = await proxyhatLaunchOptions({ apiKey, targeting: { country: "us" } });
 * try {
 *   const browser = await localBrowser.launch(launchOptions);
 *   try {
 *     const stagehand = await Stagehand.create({ browser, model: { modelName: "openai/gpt-4o" } });
 *     try {
 *       const [page] = await browser.context.pages();
 *       await page.goto("https://httpbin.org/ip");
 *       console.log(await page.locator("body").textContent());
 *     } finally {
 *       await stagehand.close();
 *     }
 *   } finally {
 *     await browser.close();
 *   }
 * } finally {
 *   await close();
 * }
 * ```
 */
export async function proxyhatLaunchOptions<T extends Record<string, unknown> = Record<string, unknown>>(
  options: ProxyHatOptions = {},
  baseOptions?: T,
): Promise<ProxyhatLaunchOptions<T>> {
  const fwd = await startForwarded(options);
  return {
    launchOptions: { ...(baseOptions ?? ({} as T)), proxy: fwd.proxy },
    close: fwd.close,
  };
}

// Infer from the consumer's peer. Stagehand 3.x has no localBrowser export
// and this helper always throws there.
type LocalBrowserInstance = typeof import("@browserbasehq/stagehand") extends {
  localBrowser: { launch(...args: never[]): Promise<infer Browser> };
} ? Browser : never;

/**
 * Stagehand **4.x** shortcut: launch a local browser behind ProxyHat and return it
 * (pass `browser` to `Stagehand.create({ browser })`) together with `close()` for the
 * local forwarder. Imports `@browserbasehq/stagehand` lazily; throws a clear error on
 * 3.x (use {@link proxyhatStagehandConfig} there). If the launch fails the forwarder
 * is closed before the error propagates. After success, close Stagehand, then
 * the browser, then the forwarder.
 */
export async function proxyhatLocalBrowser(
  options: ProxyHatOptions = {},
  baseOptions?: Record<string, unknown>,
): Promise<{ browser: LocalBrowserInstance; close(): Promise<void> }> {
  const { launchOptions, close } = await proxyhatLaunchOptions(options, baseOptions);
  try {
    const mod = (await import("@browserbasehq/stagehand")) as {
      localBrowser?: { launch(o: unknown): Promise<LocalBrowserInstance> };
    };
    if (!mod.localBrowser) {
      throw new Error(
        "stagehand-proxyhat: this @browserbasehq/stagehand has no `localBrowser` (it is 3.x). " +
          "Use proxyhatStagehandConfig() with `new Stagehand(config)` on 3.x, or upgrade to 4.x.",
      );
    }
    return { browser: await mod.localBrowser.launch(launchOptions), close };
  } catch (err) {
    await close();
    throw err;
  }
}

/**
 * **Stagehand 3.x only** (`new Stagehand({ env, localBrowserLaunchOptions })`; 4.x replaced
 * this with `Stagehand.create({ browser })` — use {@link proxyhatLocalBrowser} there).
 * Build a Stagehand constructor config whose `localBrowserLaunchOptions.proxy` is the
 * credential-less local forwarder. Any `baseConfig` you pass is preserved and merged
 * (model, systemPrompt, verbose, existing launch options, …). Returns `{ config, close }`;
 * call `close()` after `stagehand.close()`.
 *
 * ```ts
 * const { config, close } = await proxyhatStagehandConfig(
 *   { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
 *   { model: "openai/gpt-4o", verbose: 1 },
 * );
 * const stagehand = new Stagehand(config); // env defaults to "LOCAL"
 * await stagehand.init();
 * // ...
 * await stagehand.close();
 * await close();
 * ```
 *
 * `env` defaults to `"LOCAL"` (where the local proxy applies) but a `baseConfig.env`
 * is preserved. Each call mints a distinct pinned sticky IP by default; pass
 * `sticky: false` for a rotating IP.
 */
export async function proxyhatStagehandConfig<T extends StagehandConfigLike = StagehandConfigLike>(
  options: ProxyHatOptions = {},
  baseConfig?: T,
): Promise<{ config: ProxyhatStagehandConfig<T>; close(): Promise<void> }> {
  const fwd = await startForwarded(options);
  const base = baseConfig ?? ({} as T);
  const config = {
    env: "LOCAL",
    ...base,
    localBrowserLaunchOptions: {
      ...base.localBrowserLaunchOptions,
      proxy: fwd.proxy,
    },
  } as unknown as ProxyhatStagehandConfig<T>;
  return { config, close: fwd.close };
}
