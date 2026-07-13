/**
 * Lower-level example: build the proxy object yourself and drop it into
 * Stagehand's `localBrowserLaunchOptions.proxy`.
 *
 *   PROXYHAT_API_KEY=ph_xxx OPENAI_API_KEY=sk_xxx npx tsx examples/proxy-object.ts
 *
 * Use this when you already have your own Stagehand config and just want to add
 * the ProxyHat proxy. `sticky: false` would give a rotating IP per connection.
 */
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatProxy } from "stagehand-proxyhat";

const proxy = await proxyhatProxy({
  apiKey: process.env.PROXYHAT_API_KEY,
  targeting: { country: "de", city: "berlin" },
});

const stagehand = new Stagehand({
  env: "LOCAL",
  model: "openai/gpt-4o",
  localBrowserLaunchOptions: { headless: false, proxy },
});
await stagehand.init();

const page = stagehand.context.pages()[0];
await page.goto("https://httpbin.org/ip"); // exits from a Berlin residential IP
console.log(await page.content());

await stagehand.close();
