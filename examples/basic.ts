/**
 * Minimal Stagehand 3.x + ProxyHat example.
 *
 *   PROXYHAT_API_KEY=ph_xxx OPENAI_API_KEY=sk_xxx npx tsx examples/basic.ts
 *
 * The local browser is pinned to a single US residential IP for the session.
 * (Stagehand 4.x: see examples/v4.ts.)
 */
import { Stagehand } from "@browserbasehq/stagehand";
import { proxyhatStagehandConfig } from "stagehand-proxyhat";

// An API key auto-selects an active residential sub-user. `env` defaults to
// "LOCAL", where the proxy applies; other Stagehand config is preserved.
// Stagehand gets a credential-less http://127.0.0.1:<port> proxy; a local
// forwarder adds the ProxyHat credentials. Call close() when done.
const { config, close } = await proxyhatStagehandConfig(
  { apiKey: process.env.PROXYHAT_API_KEY, targeting: { country: "us" } },
  { model: "openai/gpt-4o" },
);

const stagehand = new Stagehand(config);
try {
  await stagehand.init();
  const page = stagehand.context.pages()[0]; // v3 Context API
  await page.goto("https://httpbin.org/ip"); // exits from a US residential IP
  console.log(await page.content());
} finally {
  await stagehand.close();
  await close(); // stop the local forwarder
}
