import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

const address = process.argv[2] ?? "http://127.0.0.1:4379/";
const duration = Number(process.argv[3] ?? 30) * 60 * 1000;
if (!Number.isFinite(duration) || duration < 1000 || duration > 3600000)
  throw new Error("Supply a duration in minutes between 0.02 and 60");
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 1512, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  await page.addInitScript(() => {
    const timeouts = new Set();
    const intervals = new Set();
    const objectUrls = new Set();
    const nativeSetTimeout = window.setTimeout.bind(window);
    const nativeClearTimeout = window.clearTimeout.bind(window);
    const nativeSetInterval = window.setInterval.bind(window);
    const nativeClearInterval = window.clearInterval.bind(window);
    const nativeCreateObjectURL = URL.createObjectURL.bind(URL);
    const nativeRevokeObjectURL = URL.revokeObjectURL.bind(URL);
    window.setTimeout = (callback, delay, ...args) => {
      let id;
      const wrapped =
        typeof callback === "function"
          ? function (...values) {
              timeouts.delete(id);
              return callback.apply(window, values);
            }
          : callback;
      id = nativeSetTimeout(wrapped, delay, ...args);
      timeouts.add(id);
      return id;
    };
    window.clearTimeout = (id) => {
      timeouts.delete(id);
      intervals.delete(id);
      return nativeClearTimeout(id);
    };
    window.setInterval = (callback, delay, ...args) => {
      const id = nativeSetInterval(callback, delay, ...args);
      intervals.add(id);
      return id;
    };
    window.clearInterval = (id) => {
      intervals.delete(id);
      timeouts.delete(id);
      return nativeClearInterval(id);
    };
    URL.createObjectURL = (blob) => {
      const url = nativeCreateObjectURL(blob);
      objectUrls.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      objectUrls.delete(url);
      return nativeRevokeObjectURL(url);
    };
    window.__poemResourceCounts = () => ({
      timeouts: timeouts.size,
      intervals: intervals.size,
      objectUrls: objectUrls.size,
    });
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(address);
  await page.getByRole("button", { name: "Open desktop" }).click();
  await page
    .locator('[data-app="music-box"]')
    .getByRole("button", { name: "Close", exact: true })
    .click();
  const session = await context.newCDPSession(page);
  async function sample(cycles) {
    await session.send("HeapProfiler.collectGarbage");
    const [{ usedSize }, { nodes, jsEventListeners }] = await Promise.all([
      session.send("Runtime.getHeapUsage"),
      session.send("Memory.getDOMCounters"),
    ]);
    const resources = await page.evaluate(() => window.__poemResourceCounts());
    console.log(
      JSON.stringify({
        elapsedSeconds: Math.floor((Date.now() - start) / 1000),
        cycles,
        heapBytes: usedSize,
        nodes,
        jsEventListeners,
        ...resources,
        pageErrors: errors.length,
      }),
    );
  }
  async function visit(id, task) {
    const window = page.locator(`.app-window[data-app="${id}"]`);
    await page.locator(`.app-grid [data-launch="${id}"]`).click();
    await window.getByRole("heading").first().waitFor();
    await task?.(window);
    await window.getByRole("button", { name: "Close", exact: true }).click();
    await window.waitFor({ state: "detached" });
  }
  const start = Date.now();
  let count = 0;
  let previous = 0;
  while (Date.now() - start < duration) {
    await visit("piano", async (window) => {
      await window.locator(".app-body button").first().waitFor();
      await window.locator(".app-body").focus();
      await page.keyboard.down("a");
      await page.keyboard.down("d");
      await page.keyboard.up("d");
      await page.keyboard.up("a");
    });
    await visit("arcade", async (window) => {
      const ticket = window.locator('[data-game-control="open-fishing"]');
      await ticket.click();
      await window.locator('[data-game-control="back"]').waitFor();
      await window.locator(".arc-game").waitFor();
    });
    await visit("capybara", async (window) =>
      window.getByRole("button", { name: "Feed", exact: true }).click(),
    );
    count++;
    if (count === 1 || Date.now() - previous > 120000) {
      previous = Date.now();
      await sample(count);
    }
    await delay(Math.min(12000, Math.max(0, duration - (Date.now() - start))));
  }
  await sample(count);
  assert.deepEqual(errors, []);
  console.log(
    `Completed ${count} cycles over ${Math.round((Date.now() - start) / 1000)} seconds.`,
  );
} finally {
  await browser.close();
}
