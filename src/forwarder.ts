import { anonymizeProxy, closeAnonymizedProxy } from "proxy-chain";
import type { StagehandProxy } from "./proxy.js";

/**
 * A credential-less local proxy in front of the ProxyHat gateway.
 *
 * Stagehand 4.x refuses authenticated local-browser proxies outright
 * ("Authenticated local browser proxies are not supported yet") and 3.x silently
 * drops the credentials (so every request would get a 407). The fix is a tiny
 * local forwarder that adds the `Proxy-Authorization` header itself: Chromium is
 * pointed at `http://127.0.0.1:<port>` with no username/password.
 */
export interface LocalForwarder {
  /** Credential-less proxy settings to hand to Stagehand (`server` + optional `bypass`). */
  proxy: { server: string; bypass?: string };
  /** Stop the forwarder and drop its open connections. Call after closing Stagehand. Idempotent. */
  close(): Promise<void>;
}

/** Start a local unauthenticated forwarder to the (credentialed) ProxyHat gateway proxy. */
export async function startLocalForwarder(upstream: StagehandProxy): Promise<LocalForwarder> {
  const url = new URL(upstream.server);
  // Let the gateway resolve destination names for plain HTTP requests too.
  if (url.protocol === "socks5:") url.protocol = "socks5h:";
  url.username = encodeURIComponent(upstream.username);
  url.password = encodeURIComponent(upstream.password);
  const server = await anonymizeProxy({ url: url.toString(), port: 0 });
  // Chromium sends loopback traffic direct only if told to; keep the default
  // (bypass only what the caller asked for).
  const proxy: LocalForwarder["proxy"] = { server };
  if (upstream.bypass) proxy.bypass = upstream.bypass;
  let closed: Promise<void> | undefined;
  return {
    proxy,
    close() {
      closed ??= closeAnonymizedProxy(server, true).then(() => undefined);
      return closed;
    },
  };
}
