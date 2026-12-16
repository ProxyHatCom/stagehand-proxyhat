import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

const create = vi.fn();
const closeBrowser = vi.fn();
const closeForwarder = vi.fn();
const textContent = vi.fn();
const browser = {
  close: closeBrowser,
  context: { pages: async () => [{ goto: vi.fn(), locator: () => ({ textContent }) }] },
};

vi.mock("@browserbasehq/stagehand", () => ({ Stagehand: { create } }));
vi.mock("stagehand-proxyhat", () => ({
  proxyhatLocalBrowser: async () => ({ browser, close: closeForwarder }),
}));

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

it("keeps the README 4.x quick start identical to the type-checked example", () => {
  const example = readFileSync("examples/v4.ts", "utf8").split("*/")[1]!.trim();
  const quickStart = readFileSync("README.md", "utf8").split("## Quick start (Stagehand 4.x)")[1]!;
  expect(quickStart.split("```ts")[1]!.split("```")[0]!.trim()).toBe(example);
});

it.each(["success", "create", "stagehand", "browser"])("cleans up the 4.x example in order (%s)", async (failure) => {
  const events: string[] = [];
  const step = (name: string) => {
    events.push(name);
    if (failure === name) throw new Error(name);
  };
  create.mockImplementation(async () => {
    step("create");
    return { close: async () => step("stagehand") };
  });
  textContent.mockImplementation(async () => step("read"));
  vi.spyOn(console, "log").mockImplementation(() => {});
  closeBrowser.mockImplementation(async () => step("browser"));
  closeForwarder.mockImplementation(async () => step("forwarder"));

  const run = import("../examples/v4.js");
  if (failure === "success") await run;
  else await expect(run).rejects.toThrow(failure);
  expect(create).toHaveBeenCalledWith({ browser, model: { modelName: "openai/gpt-4o" } });
  expect(events).toEqual(failure === "create"
    ? ["create", "browser", "forwarder"]
    : ["create", "read", "stagehand", "browser", "forwarder"]);
});
