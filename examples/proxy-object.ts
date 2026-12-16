/**
 * Lower-level example: get the launch options yourself and hand them to Stagehand.
 *
 *   PROXYHAT_API_KEY=ph_xxx OPENAI_API_KEY=sk_xxx npx tsx examples/proxy-object.ts
 *
 * `proxyhatLaunchOptions` merges your own launch options with a credential-less
 * local proxy (Stagehand cannot take ProxyHat's username/password directly) and
 * returns `close()` for the local forwarder. `sticky: false` gives a rotating IP.
 */
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatLaunchOptions } from "stagehand-proxyhat";

const { launchOptions, close } = await proxyhatLaunchOptions(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "de" } },
  { headless: false },
);

// Stagehand 3.x shown; on 4.x pass the same `launchOptions` to `localBrowser.launch()`.
const stagehand = new Stagehand({ env: "LOCAL", model: "openai/gpt-4o", localBrowserLaunchOptions: launchOptions });
try {
  await stagehand.init();
  const page = stagehand.context.pages()[0];
  await page.goto("https://httpbin.org/ip"); // exits from a German residential IP
  console.log(await page.content());
} finally {
  await stagehand.close();
  await close();
}
