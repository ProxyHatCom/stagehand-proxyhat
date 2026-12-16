import { buildStagehandProxy, type StagehandProxy, type ProxyHatProxyOptions } from "./proxy.js";
import { resolveCredentials, type CredentialOptions } from "./resolve.js";

export type { StagehandProxy, ProxyHatProxyOptions, ResolvedCredentials } from "./proxy.js";
export type { CredentialOptions } from "./resolve.js";
export { buildStagehandProxy } from "./proxy.js";
export { resolveCredentials } from "./resolve.js";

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

/** The config {@link proxyhatStagehandConfig} returns: `baseConfig` with the ProxyHat proxy merged in. */
export type ProxyhatStagehandConfig<T extends StagehandConfigLike> = Omit<
  T,
  "env" | "localBrowserLaunchOptions"
> & {
  env: "LOCAL" | "BROWSERBASE";
  localBrowserLaunchOptions: NonNullable<T["localBrowserLaunchOptions"]> & { proxy: StagehandProxy };
};

/**
 * Resolve credentials and build the proxy object for Stagehand's **local** browser.
 * This is the plain proxy — spread it into `localBrowserLaunchOptions.proxy` yourself:
 *
 * ```ts
 * import { Stagehand } from "@browserbasehq/stagehand";
 * import { proxyhatProxy } from "stagehand-proxyhat";
 *
 * const proxy = await proxyhatProxy({ apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } });
 * const stagehand = new Stagehand({ env: "LOCAL", localBrowserLaunchOptions: { proxy } });
 * await stagehand.init();
 * ```
 *
 * By default the proxy is a pinned **sticky** residential IP for the session; pass
 * `sticky: false` for a fresh rotating IP per connection.
 */
export async function proxyhatProxy(options: ProxyHatOptions = {}): Promise<StagehandProxy> {
  const credentials = await resolveCredentials(options);
  return buildStagehandProxy(credentials, options);
}

/**
 * Stagehand **4.x**: build the launch options for `localBrowser.launch()` — your own
 * `baseOptions` (headless, userDataDir, …) with the ProxyHat proxy set on `proxy`.
 *
 * ```ts
 * import { Stagehand, localBrowser } from "@browserbasehq/stagehand";
 * import { proxyhatLaunchOptions } from "stagehand-proxyhat";
 *
 * const browser = await localBrowser.launch(await proxyhatLaunchOptions({ apiKey, targeting: { country: "us" } }));
 * const stagehand = await Stagehand.create({ browser, model: "openai/gpt-4o" });
 * ```
 *
 * Also valid on 3.x as `localBrowserLaunchOptions`.
 */
export async function proxyhatLaunchOptions<T extends Record<string, unknown> = Record<string, unknown>>(
  options: ProxyHatOptions = {},
  baseOptions?: T,
): Promise<T & { proxy: StagehandProxy }> {
  const proxy = await proxyhatProxy(options);
  return { ...(baseOptions ?? ({} as T)), proxy };
}

/**
 * Stagehand **4.x** shortcut: launch a local browser behind ProxyHat and return the
 * `StagehandBrowser` to pass to `Stagehand.create({ browser })`. Imports
 * `@browserbasehq/stagehand` lazily and throws a clear error on 3.x (which has no
 * `localBrowser`; use {@link proxyhatStagehandConfig} there).
 */
export async function proxyhatLocalBrowser(
  options: ProxyHatOptions = {},
  baseOptions?: Record<string, unknown>,
): Promise<unknown> {
  const launchOptions = await proxyhatLaunchOptions(options, baseOptions);
  const mod = (await import("@browserbasehq/stagehand")) as {
    localBrowser?: { launch(o: unknown): Promise<unknown> };
  };
  if (!mod.localBrowser) {
    throw new Error(
      "stagehand-proxyhat: this @browserbasehq/stagehand has no `localBrowser` (it is 3.x). " +
        "Use proxyhatStagehandConfig() with `new Stagehand(config)` on 3.x, or upgrade to 4.x.",
    );
  }
  return mod.localBrowser.launch(launchOptions);
}

/**
 * **Stagehand 3.x only** (`new Stagehand({ env, localBrowserLaunchOptions })`; 4.x replaced
 * this with `Stagehand.create({ browser })` — use {@link proxyhatLocalBrowser} there).
 * Build a Stagehand constructor config routed through ProxyHat residential proxies.
 *
 * Returns a `ConstructorParams`-shaped object (v3 `V3Options`) with the ProxyHat
 * proxy set on `localBrowserLaunchOptions.proxy` — the Stagehand config key that
 * carries the local browser's proxy. Any `baseConfig` you pass is preserved and
 * merged under our proxy (model, systemPrompt, verbose, existing launch options,
 * etc.), so this composes with your own Stagehand setup:
 *
 * ```ts
 * import { Stagehand } from "@browserbasehq/stagehand";
 * import { proxyhatStagehandConfig } from "stagehand-proxyhat";
 *
 * const config = await proxyhatStagehandConfig(
 *   { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
 *   { model: "openai/gpt-4o", verbose: 1 },
 * );
 * const stagehand = new Stagehand(config); // env defaults to "LOCAL"
 * await stagehand.init(); // browser exits from a pinned US residential IP
 * ```
 *
 * `env` defaults to `"LOCAL"` (where the local proxy applies) but a `baseConfig.env`
 * is preserved. Each call mints a distinct pinned sticky IP by default; pass
 * `sticky: false` for a rotating IP.
 */
export async function proxyhatStagehandConfig<T extends StagehandConfigLike = StagehandConfigLike>(
  options: ProxyHatOptions = {},
  baseConfig?: T,
): Promise<ProxyhatStagehandConfig<T>> {
  const proxy = await proxyhatProxy(options);
  const base = baseConfig ?? ({} as T);
  return {
    env: "LOCAL",
    ...base,
    localBrowserLaunchOptions: {
      ...base.localBrowserLaunchOptions,
      proxy,
    },
  } as unknown as ProxyhatStagehandConfig<T>;
}
