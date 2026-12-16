/**
 * Stagehand 4.x + ProxyHat. Run after `npm run build` with Node 22.18+ or 24+.
 *
 *   PROXYHAT_API_KEY=ph_xxx OPENAI_API_KEY=sk_xxx node --experimental-strip-types examples/v4.ts
 */
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatLocalBrowser } from "stagehand-proxyhat";

const { browser, close } = await proxyhatLocalBrowser(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
  { headless: true },
);
try {
  const stagehand = await Stagehand.create({ browser, model: { modelName: "openai/gpt-4o" } });
  try {
    const [page] = await browser.context.pages();
    await page.goto("https://httpbin.org/ip");
    console.log(await page.locator("body").textContent());
  } finally {
    await stagehand.close();
  }
} finally {
  try {
    await browser.close();
  } finally {
    await close();
  }
}
