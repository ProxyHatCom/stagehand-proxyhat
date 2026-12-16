import { ProxyHat } from "proxyhat";
import type { ResolvedCredentials } from "./proxy.js";

export interface CredentialOptions {
  /** ProxyHat API key — auto-selects an active residential sub-user. Defaults to `PROXYHAT_API_KEY`. */
  apiKey?: string;
  /** Explicit gateway login (`proxy_username`). Defaults to `PROXYHAT_USERNAME`. */
  username?: string;
  /** Explicit gateway password (`proxy_password`). Defaults to `PROXYHAT_PASSWORD`. */
  password?: string;
  /** Pick a specific sub-user by uuid or name (with an API key). Defaults to `PROXYHAT_SUBUSER`. */
  subUser?: string;
  /** Override the management API base URL. */
  baseUrl?: string;
}

function env(name: string): string | undefined {
  const value = typeof process !== "undefined" ? process.env?.[name] : undefined;
  return value?.trim() || undefined;
}

/**
 * A sub-user the gateway will actually serve: `lifecycle_status` "active" (a missing
 * field counts as active), not provisioning (401 until registered), not suspended.
 * A traffic limit binds only when `is_traffic_limited` is set — then `traffic_limit: 0`
 * means no traffic, never unlimited.
 */
function isUsableSubUser(s: unknown): boolean {
  const u = s as {
    suspended_at?: string | null;
    provisioning?: boolean;
    lifecycle_status?: string;
    is_traffic_limited?: boolean;
    traffic_limit: number;
    used_traffic: number;
  };
  if (u.suspended_at || u.provisioning) return false;
  if (u.lifecycle_status && u.lifecycle_status !== "active") return false;
  if (u.is_traffic_limited) return u.used_traffic < u.traffic_limit;
  return true;
}

/**
 * Resolve gateway credentials from explicit options or the environment.
 *
 * Precedence: explicit `username`/`password` (or `PROXYHAT_USERNAME`/`PASSWORD`)
 * win; otherwise an API key (`PROXYHAT_API_KEY`) looks up your sub-users and
 * picks an active one with remaining traffic — or the one named by `subUser`.
 */
export async function resolveCredentials(options: CredentialOptions = {}): Promise<ResolvedCredentials> {
  const username = options.username ?? env("PROXYHAT_USERNAME");
  const password = options.password ?? env("PROXYHAT_PASSWORD");
  if (username && password) return { username, password };

  const apiKey = options.apiKey ?? env("PROXYHAT_API_KEY");
  if (!apiKey) {
    throw new Error(
      "stagehand-proxyhat: no credentials. Pass { apiKey } (or PROXYHAT_API_KEY), " +
        "or { username, password } (PROXYHAT_USERNAME / PROXYHAT_PASSWORD).",
    );
  }

  const client = new ProxyHat({ apiKey, baseUrl: options.baseUrl });
  const list = await client.sub_users.list();
  const want = (options.subUser ?? env("PROXYHAT_SUBUSER"))?.trim();
  const usable = list.filter(isUsableSubUser);
  const chosen = want ? list.find((s) => s.uuid === want || s.name === want) : usable[0];

  if (!chosen?.proxy_username || !chosen?.proxy_password) {
    throw new Error(
      want
        ? `stagehand-proxyhat: no sub-user matched "${want}" (or it has no proxy credentials).`
        : "stagehand-proxyhat: no usable sub-user found (all suspended or out of traffic). " +
          "Create one, top up, or pass { subUser }.",
    );
  }
  return { username: chosen.proxy_username, password: chosen.proxy_password };
}
