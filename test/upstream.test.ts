import { afterEach, describe, expect, it } from "vitest";
import * as stagehand from "@browserbasehq/stagehand";
import { proxyhatLaunchOptions } from "../src/index.js";

// Runs against the REAL installed Stagehand so an upstream API change (as 4.x was) can't hide.
const v4 = "LocalBrowserLaunchOptionsSchema" in stagehand;
const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (closers.length) await closers.pop()!();
});

type Launch = (o: unknown) => Promise<unknown>;
const launch = (): Launch => (stagehand as unknown as { localBrowser: { launch: Launch } }).localBrowser.launch;

describe("real @browserbasehq/stagehand", () => {
  it.runIf(v4)("4.x: Stagehand's own launch validation rejects credentialed proxies", async () => {
    await expect(
      launch()({ executablePath: "/nonexistent/chrome", proxy: { server: "http://gate.proxyhat.com:8080", username: "u", password: "p" } }),
    ).rejects.toThrow(/Authenticated local browser proxies are not supported/);
  });

  it.runIf(v4)("4.x: our forwarder options pass launch validation (fails later, at the missing Chrome)", async () => {
    const { launchOptions, close } = await proxyhatLaunchOptions(
      { username: "u", password: "p", targeting: { country: "us" } },
      { executablePath: "/nonexistent/chrome", headless: true },
    );
    closers.push(close);
    expect(launchOptions.proxy.server).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const err = await launch()(launchOptions).then(
      () => "launched",
      (e: Error) => e.message,
    );
    expect(err).not.toMatch(/Authenticated local browser proxies/);
    expect(err).not.toBe("launched");
  });

  it.runIf(!v4)("3.x: exports Stagehand (constructor config shape is used)", () => {
    expect(typeof (stagehand as { Stagehand?: unknown }).Stagehand).toBe("function");
  });
});
