/**
 * Stagehand 4.x + ProxyHat.
 *
 *   PROXYHAT_API_KEY=ph_xxx OPENAI_API_KEY=sk_xxx npx tsx examples/v4.ts
 */
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatLocalBrowser } from "stagehand-proxyhat";

// Launches a local browser through a pinned US residential IP via a local
// credential-less forwarder (4.x rejects authenticated local proxies itself).
const { browser: rawBrowser, close } = await proxyhatLocalBrowser(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
  { headless: true },
);
const browser = rawBrowser as Parameters<typeof Stagehand.create>[0]["browser"];

const stagehand = await Stagehand.create({ browser, model: "openai/gpt-4o" });
try {
  const [page] = await browser.context.pages();
  await page.goto("https://httpbin.org/ip");
  console.log(await page.content());
} finally {
  await stagehand.close();
  await close(); // stop the local forwarder
}
