import { describe, expect, it } from "vitest";
import * as stagehand from "@browserbasehq/stagehand";
import { proxyhatLaunchOptions } from "../src/index.js";

// Runs against the REAL installed Stagehand so an upstream API change (as 4.x was) can't hide.
const v4 = "LocalBrowserLaunchOptionsSchema" in stagehand;

describe("real @browserbasehq/stagehand", () => {
  it.runIf(v4)("4.x: launch options with our proxy pass Stagehand's own schema", async () => {
    const schema = (stagehand as unknown as { LocalBrowserLaunchOptionsSchema: { parse(v: unknown): { proxy?: unknown } } })
      .LocalBrowserLaunchOptionsSchema;
    const opts = await proxyhatLaunchOptions(
      { username: "u", password: "p", targeting: { country: "us" } },
      { headless: true },
    );
    const parsed = schema.parse(opts);
    expect(parsed.proxy).toMatchObject({ server: "http://gate.proxyhat.com:8080", password: "p" });
    expect(typeof (stagehand as unknown as { localBrowser: { launch: unknown } }).localBrowser.launch).toBe("function");
  });

  it.runIf(!v4)("3.x: exports Stagehand (constructor config shape is used)", () => {
    expect(typeof (stagehand as { Stagehand?: unknown }).Stagehand).toBe("function");
  });
});
