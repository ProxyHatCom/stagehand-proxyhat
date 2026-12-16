/**
 * Stagehand 4.x + ProxyHat.
 *
 *   PROXYHAT_API_KEY=ph_xxx OPENAI_API_KEY=sk_xxx npx tsx examples/v4.ts
 */
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatLocalBrowser } from "stagehand-proxyhat";

// Launches a local browser through a pinned US residential IP (stagehand 4.x `localBrowser.launch({ proxy })`).
const browser = (await proxyhatLocalBrowser(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
  { headless: true },
)) as Parameters<typeof Stagehand.create>[0]["browser"];

const stagehand = await Stagehand.create({ browser, model: "openai/gpt-4o" });
const [page] = await browser.context.pages();
await page.goto("https://httpbin.org/ip");
console.log(await page.content());
await stagehand.close();
