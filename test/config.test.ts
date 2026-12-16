import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

const listMock = vi.fn();
const upstreams: Array<{ server: string; username: string; password: string; bypass?: string }> = [];
const closeMock = vi.fn(async () => {});
const last = () => upstreams[upstreams.length - 1]!;

// The real forwarder binds a local port; here we only record what it would forward to.
vi.mock("../src/forwarder.js", () => ({
  startLocalForwarder: async (up: { server: string; username: string; password: string; bypass?: string }) => {
    upstreams.push(up);
    return { proxy: { server: "http://127.0.0.1:55555", ...(up.bypass ? { bypass: up.bypass } : {}) }, close: closeMock };
  },
}));

// Mock the SDK sub-user lookup so the API-key path never hits the network.
vi.mock("proxyhat", async (importOriginal) => {
  const actual = await importOriginal<typeof import("proxyhat")>();
  return {
    ...actual,
    ProxyHat: class {
      sub_users = { list: listMock };
    },
  };
});

// Imported after the mock is registered.
const { proxyhatProxy, proxyhatStagehandConfig, proxyhatLaunchOptions } = await import("../src/index.js");

afterEach(() => {
  listMock.mockReset();
  closeMock.mockClear();
  upstreams.length = 0;
});

describe("proxyhatProxy", () => {
  it("resolves and returns a Stagehand local proxy object", async () => {
    const proxy = await proxyhatProxy({ username: "u", password: "p", protocol: "socks5" });
    expect(proxy.server).toBe("socks5://gate.proxyhat.com:1080");
    expect(proxy.password).toBe("p");
  });

  it("uses SDK-resolved credentials from an API key", async () => {
    listMock.mockResolvedValue([
      { uuid: "2", name: "live", lifecycle_status: "active", suspended_at: null, traffic_limit: 0, used_traffic: 5, proxy_username: "gwu", proxy_password: "gwp" },
    ]);
    const proxy = await proxyhatProxy({ apiKey: "ph_key", targeting: { country: "us" } });
    expect(proxy.server).toBe("http://gate.proxyhat.com:8080");
    expect(proxy.username).toContain("gwu-country-us");
    expect(proxy.password).toBe("gwp");
  });
});

describe("proxyhatStagehandConfig", () => {
  it("hands Stagehand a credential-less local proxy and defaults env to LOCAL", async () => {
    const { config } = await proxyhatStagehandConfig({ username: "u", password: "p", targeting: { country: "us" } });
    expect(config.env).toBe("LOCAL");
    expect(config.localBrowserLaunchOptions.proxy).toEqual({ server: "http://127.0.0.1:55555" });
    // ...and the forwarder was pointed at the credentialed gateway.
    expect(last().server).toBe("http://gate.proxyhat.com:8080");
    expect(last().username).toContain("u-country-us");
    expect(last().password).toBe("p");
  });

  it("exposes close() that stops the forwarder", async () => {
    const { close } = await proxyhatStagehandConfig({ username: "u", password: "p" });
    await close();
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it("carries geo targeting and a sticky sid by default", async () => {
    await proxyhatStagehandConfig({
      username: "u",
      password: "p",
      targeting: { country: "us", region: "california", city: "los_angeles" },
    });
    expect(last().username).toContain("country-us-region-california-city-los_angeles");
    expect(last().username).toContain("-sid-");
    expect(last().username).toContain("-ttl-30m");
  });

  it("rotates (no sid) when sticky is false", async () => {
    await proxyhatStagehandConfig({ username: "u", password: "p", sticky: false });
    expect(last().username).not.toContain("-sid-");
  });

  it("mints a distinct pinned IP per call by default", async () => {
    await proxyhatStagehandConfig({ username: "u", password: "p", targeting: { country: "us" } });
    await proxyhatStagehandConfig({ username: "u", password: "p", targeting: { country: "us" } });
    expect(upstreams[0]!.username).not.toBe(upstreams[1]!.username);
  });

  it("merges over baseConfig, preserving its keys and letting our proxy win", async () => {
    const { config } = await proxyhatStagehandConfig(
      { username: "u", password: "p" },
      {
        env: "LOCAL",
        model: "openai/gpt-4o",
        verbose: 1,
        systemPrompt: "be concise",
        localBrowserLaunchOptions: {
          headless: false,
          proxy: { server: "http://ignored:1", username: "old", password: "old" },
        },
      } as const,
    );
    expectTypeOf(config.localBrowserLaunchOptions.headless).toEqualTypeOf<false>();
    expectTypeOf(config.localBrowserLaunchOptions.proxy).toEqualTypeOf<{ server: string; bypass?: string }>();
    expect(config.model).toBe("openai/gpt-4o");
    expect(config.verbose).toBe(1);
    expect(config.systemPrompt).toBe("be concise");
    expect(config.localBrowserLaunchOptions.headless).toBe(false);
    expect(config.localBrowserLaunchOptions.proxy).toEqual({ server: "http://127.0.0.1:55555" });
  });

  it("preserves a baseConfig env instead of forcing LOCAL", async () => {
    const { config } = await proxyhatStagehandConfig({ username: "u", password: "p" }, { env: "BROWSERBASE" } as const);
    expect(config.env).toBe("BROWSERBASE");
  });

  it("resolves credentials from an API key via the SDK", async () => {
    listMock.mockResolvedValue([
      { uuid: "2", name: "live", lifecycle_status: "active", suspended_at: null, traffic_limit: 0, used_traffic: 5, proxy_username: "gwu", proxy_password: "gwp" },
    ]);
    await proxyhatStagehandConfig({ apiKey: "ph_key", targeting: { country: "us" } });
    expect(last().username).toContain("gwu-country-us");
    expect(last().password).toBe("gwp");
  });

  it("passes bypass to the local proxy", async () => {
    const { config } = await proxyhatStagehandConfig({ username: "u", password: "p", bypass: "*.internal" });
    expect(config.localBrowserLaunchOptions.proxy).toEqual({ server: "http://127.0.0.1:55555", bypass: "*.internal" });
  });
});

describe("proxyhatLaunchOptions", () => {
  it("returns credential-less launch options merged over base options, plus close()", async () => {
    const { launchOptions, close } = await proxyhatLaunchOptions(
      { username: "u", password: "p" },
      { headless: true, proxy: { server: "http://ignored:1", username: "old", password: "old" } } as const,
    );
    expectTypeOf(launchOptions.headless).toEqualTypeOf<true>();
    expectTypeOf(launchOptions.proxy).toEqualTypeOf<{ server: string; bypass?: string }>();
    expect(launchOptions).toEqual({ headless: true, proxy: { server: "http://127.0.0.1:55555" } });
    await close();
    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});
