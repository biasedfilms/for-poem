import { chromium, expect } from "@playwright/test";

const address = process.argv[2] ?? "http://127.0.0.1:4372/";
const browser = await chromium.launch();
const results = [];
async function waitForWelcome(page, { dismissOpening = false } = {}) {
  const overlay = page.locator(".opening-overlay");
  const skip = page.getByRole("button", { name: "Skip opening", exact: true });
  const welcome = page.getByRole("heading", { name: "Welcome to For Poem" });
  await expect
    .poll(
      async () => {
        if (await skip.isVisible()) return "opening";
        if (await welcome.isVisible()) return "welcome";
        return "starting";
      },
      {
        timeout: 20_000,
        message:
          "The app should show its opening or reach onboarding before profiling",
      },
    )
    .not.toBe("starting");
  if (await skip.isVisible()) {
    if (dismissOpening) await skip.click();
    else await expect(overlay).toHaveCount(0, { timeout: 20_000 });
  }
  await expect(welcome).toBeVisible({ timeout: 20_000 });
}
try {
  for (const sample of [
    { name: "desktop", viewport: { width: 1440, height: 900 }, cpu: 1 },
    { name: "mobile-4x-cpu", viewport: { width: 390, height: 844 }, cpu: 4 },
  ]) {
    const context = await browser.newContext({
      viewport: sample.viewport,
      deviceScaleFactor: 2,
      reducedMotion: "no-preference",
    });
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: sample.cpu });
    await page.addInitScript(() => {
      window.motionProfile = { frames: [], longTasks: [], lcp: 0, cls: 0 };
      let previous;
      const frame = (now) => {
        if (previous !== undefined)
          window.motionProfile.frames.push({
            time: now,
            delta: now - previous,
          });
        previous = now;
        if (!performance.getEntriesByName("opening-finished").length)
          requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          window.motionProfile.longTasks.push({
            time: entry.startTime,
            duration: entry.duration,
          });
      }).observe({ type: "longtask", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          window.motionProfile.lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          if (!entry.hadRecentInput) window.motionProfile.cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(address);
    await waitForWelcome(page);
    const timing = await page.evaluate(() => {
      const start = performance.getEntriesByName("opening-start")[0].startTime;
      const end = performance.getEntriesByName("opening-finished")[0].startTime;
      const frames = window.motionProfile.frames
        .filter((entry) => entry.time >= start && entry.time <= end)
        .map((entry) => entry.delta)
        .sort((a, b) => a - b);
      return {
        shellReadyMs: performance.getEntriesByName("shell-ready")[0].startTime,
        openingMs: end - start,
        lcpMs: window.motionProfile.lcp,
        cls: window.motionProfile.cls,
        frameCount: frames.length,
        medianFrameMs: frames[Math.floor(frames.length * 0.5)],
        p95FrameMs: frames[Math.floor(frames.length * 0.95)],
        maxFrameMs: frames.at(-1),
        framesOver34ms: frames.filter((value) => value > 34).length,
        longTasks: window.motionProfile.longTasks,
        remainingOpeningAnimations: document
          .getAnimations()
          .filter((animation) =>
            animation.effect?.target?.closest?.(".opening-overlay"),
          ).length,
      };
    });
    results.push({ ...sample, ...timing, errors });
    expect(errors).toEqual([]);
    await context.close();
  }
  // Real UI replay and mount/dispose cycles. Sampling is after each complete cycle and GC.
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  await page.goto(address);
  await waitForWelcome(page, { dismissOpening: true });
  await page.getByRole("button", { name: "Open desktop", exact: true }).click();
  await page
    .locator('[data-app="music-box"]')
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(page.locator('[data-app="music-box"]')).toHaveCount(0);
  await page.locator('.app-grid [data-launch="settings"]').click();
  const settings = page.locator('.app-window[data-app="settings"]');
  await expect(
    settings.getByRole("button", { name: "Replay opening", exact: true }),
  ).toBeVisible();
  const session = await context.newCDPSession(page);
  const cycles = [];
  for (let cycle = 1; cycle <= 10; cycle++) {
    await settings
      .getByRole("button", { name: "Replay opening", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Skip opening", exact: true })
      .click();
    await expect(page.locator(".opening-overlay")).toHaveCount(0);
    await page.locator('.app-grid [data-launch="piano"]').click();
    const piano = page.locator('.app-window[data-app="piano"]');
    await expect(
      piano.getByRole("heading", { name: "Piano", exact: true }).first(),
    ).toBeVisible();
    await piano.getByRole("button", { name: "Close", exact: true }).click();
    await expect(piano).toHaveCount(0);
    await session.send("HeapProfiler.collectGarbage");
    const [{ usedSize }, counters] = await Promise.all([
      session.send("Runtime.getHeapUsage"),
      session.send("Memory.getDOMCounters"),
    ]);
    const openingNodes = await page.locator(".opening-overlay").count();
    const openingAnimations = await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((animation) =>
            animation.effect?.target?.closest?.(".opening-overlay"),
          ).length,
    );
    expect(openingNodes, `opening nodes remain after cycle ${cycle}`).toBe(0);
    expect(
      openingAnimations,
      `opening animations remain after cycle ${cycle}`,
    ).toBe(0);
    cycles.push({
      cycle,
      heapBytes: usedSize,
      ...counters,
      openingNodes,
      openingAnimations,
    });
  }
  results.push({ name: "ten-replay-and-piano-cycles", cycles });
  await context.close();
  console.log(
    JSON.stringify(
      {
        environment:
          "Local macOS headless Chromium, DPR 2, no network throttle. Single samples, not field metrics or physical-device certification.",
        results,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
