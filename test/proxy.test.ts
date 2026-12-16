import { describe, expect, it } from "vitest";
import { buildStagehandProxy } from "../src/proxy.js";

const creds = { username: "user", password: "pass" };

describe("buildStagehandProxy", () => {
  it("returns a proxy object with server/username/password", () => {
    const proxy = buildStagehandProxy(creds, { targeting: { country: "us" } });
    expect(proxy.server).toBe("http://gate.proxyhat.com:8080");
    expect(proxy.username).toContain("user-country-us");
    expect(proxy.password).toBe("pass");
  });

  it("pins a fresh sticky IP by default (distinct sid per session)", () => {
    const a = buildStagehandProxy(creds, { targeting: { country: "us" } });
    const b = buildStagehandProxy(creds, { targeting: { country: "us" } });
    expect(a.username).toContain("-sid-");
    expect(a.username).toContain("-ttl-30m");
    // Each Stagehand instance gets its own pinned IP.
    expect(a.username).not.toBe(b.username);
  });

  it("respects a custom stickyTtl", () => {
    const proxy = buildStagehandProxy(creds, { targeting: { country: "de" }, stickyTtl: "12h" });
    expect(proxy.username).toContain("-ttl-12h");
  });

  it("never pins an IP when sticky is false (rotating)", () => {
    const proxy = buildStagehandProxy(creds, { sticky: false, targeting: { country: "us" } });
    expect(proxy.username).not.toContain("-sid-");
    expect(proxy.username).toContain("country-us");
  });

  it("reflects geo targeting in the username", () => {
    const proxy = buildStagehandProxy(creds, {
      sticky: false,
      targeting: { country: "us", region: "california", city: "los angeles", filter: "high" },
    });
    expect(proxy.username).toContain("country-us");
    expect(proxy.username).toContain("region-california");
    expect(proxy.username).toContain("city-los_angeles");
    expect(proxy.username).toContain("filter-high");
  });

  it("supports the socks5 protocol and port", () => {
    const proxy = buildStagehandProxy(creds, { protocol: "socks5", targeting: { country: "us" } });
    expect(proxy.server).toBe("socks5://gate.proxyhat.com:1080");
  });

  it("passes bypass through when set", () => {
    const proxy = buildStagehandProxy(creds, { bypass: "*.internal.example.com" });
    expect(proxy.bypass).toBe("*.internal.example.com");
  });

  it("omits bypass when not set", () => {
    const proxy = buildStagehandProxy(creds, {});
    expect(proxy.bypass).toBeUndefined();
  });

  it("throws when city is set without region", () => {
    expect(() => buildStagehandProxy(creds, { targeting: { country: "us", city: "los_angeles" } })).toThrow(
      /city requires targeting.region/,
    );
  });

  it("accepts region + city", () => {
    const proxy = buildStagehandProxy(creds, { targeting: { country: "us", region: "california", city: "los_angeles" } });
    expect(proxy.username).toContain("region-california-city-los_angeles");
  });

  it.each(["any", "ANY", " ", ""])("treats region %j as missing for the city check", (region) => {
    expect(() => buildStagehandProxy(creds, { targeting: { country: "us", region, city: "los_angeles" } })).toThrow(
      /city requires targeting.region/,
    );
  });
});
