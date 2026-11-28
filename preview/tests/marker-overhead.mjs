/** Run the same key-down and release with marking off and on. One session at a time. */
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    playwright: { type: "string" },
    channel: { type: "string" },
    out: { type: "string", default: "marker-overhead.json" },
  },
});
const target = new URL(process.env.PREVIEW_URL || "http://127.0.0.1:3000");
if (
  target.protocol !== "https:" &&
  !(
    target.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname)
  )
) {
  throw Error("Use an HTTPS preview or a local gateway.");
}
const require = createRequire(import.meta.url);
const { chromium } = require(
  values.playwright ? resolve(values.playwright) : "playwright",
);
const browser = await chromium.launch({
  channel: values.channel,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const runs = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  // Time the production draw and synchronous readback, without adding a second canvas read.
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const draw = proto.drawImage,
      read = proto.getImageData;
    const starts = new WeakMap();
    window.readbackMs = [];
    proto.drawImage = function (...args) {
      if (
        this.canvas.width === 192 &&
        this.canvas.height === 1 &&
        args[0] instanceof HTMLVideoElement
      ) {
        starts.set(this, performance.now());
      }
      return draw.apply(this, args);
    };
    proto.getImageData = function (...args) {
      const result = read.apply(this, args);
      if (starts.has(this)) {
        window.readbackMs.push(performance.now() - starts.get(this));
        starts.delete(this);
      }
      return result;
    };
  });
  const enter = page.locator("#enter");
  const frame = () =>
    page
      .locator("video")
      .evaluate(
        (v) =>
          new Promise((done) =>
            v.requestVideoFrameCallback((_, m) =>
              done({ time: m.expectedDisplayTime, count: m.presentedFrames }),
            ),
          ),
      );
  // Exclude the first visit from warm comparisons. Reverse order every pair.
  const arms = [false, false, true, true, false, false, true, true, false];
  for (const [index, mark] of arms.entries()) {
    const url = new URL(target);
    url.searchParams.set("noiseSeed", "42");
    url.searchParams.set("debug", mark ? "1" : "0");
    await page.goto(url.href);
    const invite = page.locator("#invite");
    await invite.or(page.locator("#enter:enabled")).first().waitFor();
    if (await invite.isVisible()) {
      if (!process.env.PREVIEW_INVITE)
        throw Error("Set PREVIEW_INVITE privately.");
      await invite.fill(process.env.PREVIEW_INVITE);
      await invite.press("Enter");
    }
    await enter.click();
    await page.waitForFunction(
      () =>
        ["playing", "ended", "failed"].includes(
          window.worldDiagnostics().phase,
        ),
      null,
      { timeout: 22 * 60_000 },
    );
    if (
      await page.evaluate(() => window.worldDiagnostics().phase !== "playing")
    )
      throw Error("Visit did not reach playback.");
    const start = await frame();
    await page.waitForTimeout(1000);
    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(1500);
    await page.keyboard.up("ArrowRight");
    await page.waitForTimeout(9500);
    const end = await frame();
    const result = await page.evaluate(() => {
      const { first, latency, gap, phase } = window.worldDiagnostics();
      if (phase !== "playing" || document.hidden)
        throw Error("Observation interrupted.");
      return {
        firstMs: first,
        markedInputMs: latency,
        maxFrameGapMs: gap,
        readbackMs: window.readbackMs,
      };
    });
    if (mark && result.markedInputMs === null)
      throw Error("No marked input reached the screen.");
    const fps = (1000 * (end.count - start.count)) / (end.time - start.time);
    runs.push({
      warmup: index === 0,
      index,
      marker: mark,
      fps,
      version: browser.version(),
      ...result,
    });
    await enter.click();
    await page.waitForFunction(
      () => window.worldDiagnostics().phase === "ended",
    );
    await writeFile(values.out, JSON.stringify(runs, null, 2) + "\n");
    console.log(
      "Visit",
      index + 1,
      "marking",
      mark ? "on" : "off",
      fps.toFixed(2),
      "FPS,",
      result.readbackMs.length,
      "pixel reads",
    );
    await page.waitForTimeout(1200);
  }
} finally {
  await browser.close();
}
