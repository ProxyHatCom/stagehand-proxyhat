import { afterEach, describe, expect, it, vi } from "vitest";

const listMock = vi.fn();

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
const { proxyhatProxy, proxyhatStagehandConfig } = await import("../src/index.js");

afterEach(() => {
  listMock.mockReset();
});

describe("proxyhatProxy", () => {
  it("resolves and returns a Stagehand local proxy object", async () => {
    const proxy = await proxyhatProxy({ username: "u", password: "p", protocol: "socks5" });
    expect(proxy.server).toBe("socks5://gate.proxyhat.com:1080");
    expect(proxy.password).toBe("p");
  });

  it("uses SDK-resolved credentials from an API key", async () => {
    listMock.mockResolvedValue([
      { uuid: "2", name: "live", suspended_at: null, traffic_limit: 0, used_traffic: 5, proxy_username: "gwu", proxy_password: "gwp" },
    ]);
    const proxy = await proxyhatProxy({ apiKey: "ph_key", targeting: { country: "us" } });
    expect(proxy.server).toBe("http://gate.proxyhat.com:8080");
    expect(proxy.username).toContain("gwu-country-us");
    expect(proxy.password).toBe("gwp");
  });
});

describe("proxyhatStagehandConfig", () => {
  it("puts the proxy on localBrowserLaunchOptions.proxy and defaults env to LOCAL", async () => {
    const config = await proxyhatStagehandConfig({ username: "u", password: "p", targeting: { country: "us" } });
    expect(config.env).toBe("LOCAL");
    const proxy = config.localBrowserLaunchOptions.proxy;
    expect(proxy.server).toBe("http://gate.proxyhat.com:8080");
    expect(proxy.username).toContain("u-country-us");
    expect(proxy.password).toBe("p");
  });

  it("carries geo targeting and a sticky sid by default", async () => {
    const config = await proxyhatStagehandConfig({
      username: "u",
      password: "p",
      targeting: { country: "us", region: "california", city: "los_angeles" },
    });
    const username = config.localBrowserLaunchOptions.proxy.username;
    expect(username).toContain("country-us");
    expect(username).toContain("city-los_angeles");
    expect(username).toContain("-sid-");
    expect(username).toContain("-ttl-30m");
  });

  it("rotates (no sid) when sticky is false", async () => {
    const config = await proxyhatStagehandConfig({ username: "u", password: "p", sticky: false });
    expect(config.localBrowserLaunchOptions.proxy.username).not.toContain("-sid-");
  });

  it("mints a distinct pinned IP per call by default", async () => {
    const a = await proxyhatStagehandConfig({ username: "u", password: "p", targeting: { country: "us" } });
    const b = await proxyhatStagehandConfig({ username: "u", password: "p", targeting: { country: "us" } });
    expect(a.localBrowserLaunchOptions.proxy.username).not.toBe(b.localBrowserLaunchOptions.proxy.username);
  });

  it("merges over baseConfig, preserving its keys and letting our proxy win", async () => {
    const config = await proxyhatStagehandConfig(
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
    // Base keys preserved.
    expect(config.model).toBe("openai/gpt-4o");
    expect(config.verbose).toBe(1);
    expect(config.systemPrompt).toBe("be concise");
    // Existing launch options preserved.
    expect(config.localBrowserLaunchOptions.headless).toBe(false);
    // Our proxy wins over the one in baseConfig.
    expect(config.localBrowserLaunchOptions.proxy.server).toBe("http://gate.proxyhat.com:8080");
    expect(config.localBrowserLaunchOptions.proxy.password).toBe("p");
  });

  it("preserves a baseConfig env instead of forcing LOCAL", async () => {
    const config = await proxyhatStagehandConfig(
      { username: "u", password: "p" },
      { env: "BROWSERBASE" } as const,
    );
    expect(config.env).toBe("BROWSERBASE");
  });

  it("resolves credentials from an API key via the SDK", async () => {
    listMock.mockResolvedValue([
      { uuid: "2", name: "live", suspended_at: null, traffic_limit: 0, used_traffic: 5, proxy_username: "gwu", proxy_password: "gwp" },
    ]);
    const config = await proxyhatStagehandConfig({ apiKey: "ph_key", targeting: { country: "us" } });
    expect(config.localBrowserLaunchOptions.proxy.username).toContain("gwu-country-us");
    expect(config.localBrowserLaunchOptions.proxy.password).toBe("gwp");
  });
});
