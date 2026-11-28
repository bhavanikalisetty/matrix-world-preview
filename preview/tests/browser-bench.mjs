/** Run from Node 22+. See BROWSER-BENCH.md. No fal API key is required. */
import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";

const { values: opts } = parseArgs({
  options: {
    pairs: { type: "string", default: "10" },
    seconds: { type: "string", default: "12" },
    out: { type: "string", default: "browser-bench.json" },
    resume: { type: "boolean" },
    playwright: { type: "string" },
    channel: { type: "string" },
    headed: { type: "boolean" },
    relay: { type: "boolean" },
    "control-check": { type: "boolean" },
    reference: { type: "string", default: "eager" },
    candidate: { type: "string", default: "progressive" },
    "reference-lead": { type: "string" },
    "candidate-lead": { type: "string" },
    "candidate-only": { type: "boolean" },
  },
});
const pairs = Number(opts.pairs),
  seconds = Number(opts.seconds);
function variant(mode, lead) {
  if (
    !["eager", "progressive", "prefill"].includes(mode) ||
    (lead !== undefined && !["3", "6", "12"].includes(lead))
  ) {
    throw Error(
      "Use eager, progressive or prefill, with a queue lead of 3, 6 or 12 frames.",
    );
  }
  return {
    mode,
    lead: lead === undefined ? null : Number(lead),
    label: mode + "/lead-" + (lead ?? "default"),
  };
}
const variants = {
  reference: variant(opts.reference, opts["reference-lead"]),
  candidate: variant(opts.candidate, opts["candidate-lead"]),
};
const originalVariants = {
  reference: variant("eager"),
  candidate: variant("progressive"),
};
if (
  !Number.isInteger(pairs) ||
  pairs < 1 ||
  pairs > 40 ||
  !(seconds >= 5 && seconds <= 25)
) {
  throw Error("Use 1–40 pairs and 5–25 seconds of playback per visit.");
}
const url = new URL(process.env.PREVIEW_URL || "http://127.0.0.1:3000/");
if (
  url.username ||
  url.password ||
  url.search ||
  url.hash ||
  !["http:", "https:"].includes(url.protocol) ||
  (url.protocol !== "https:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
) {
  throw Error("PREVIEW_URL must be a clean HTTPS or loopback URL.");
}
const require = createRequire(import.meta.url);
const { chromium } = require(
  opts.playwright ? resolve(opts.playwright) : "playwright",
);
const output = resolve(opts.out);
const round = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);
function median(xs) {
  const sorted = [...xs].sort((a, b) => a - b),
    n = sorted.length;
  return n ? (sorted[(n - 1) >> 1] + sorted[n >> 1]) / 2 : null;
}
const settings = {
  version: 1,
  target: url.origin + url.pathname,
  pairs,
  seconds,
  relay: !!opts.relay,
  headless: !opts.headed,
  controlCheck: !!opts["control-check"],
  variants,
  candidateOnly: !!opts["candidate-only"],
};
let report = { settings, runs: [], controls: null, summary: {} };
try {
  const old = JSON.parse(await readFile(output, "utf8"));
  if (
    !opts.resume ||
    !isDeepStrictEqual(
      { variants: originalVariants, candidateOnly: false, ...old.settings },
      settings,
    )
  ) {
    throw Error(
      "Existing output requires --resume with matching options, or a new --out path.",
    );
  }
  // Version 1 used a distinct mode name for each arm and no queue override.
  // Only that original design may infer an arm from the mode on resume.
  if (!old.settings.variants) {
    for (const row of [
      ...old.runs,
      old.controls?.steady,
      old.controls?.turn,
    ].filter(Boolean)) {
      const arm = Object.keys(originalVariants).find(
        (arm) => originalVariants[arm].mode === row.mode,
      );
      if (!arm) throw Error("Unknown mode in the original benchmark file.");
      Object.assign(row, {
        arm,
        variant: originalVariants[arm].label,
        lead: null,
      });
    }
  }
  report = { ...old, settings };
} catch (err) {
  if (err.code !== "ENOENT") throw err;
}
function summarize() {
  const complete = [];
  for (let i = 0; i < pairs; i++) {
    const find = (arm) =>
      report.runs.find((x) => x.pair === i && x.arm === arm && x.ok);
    const a = find("reference"),
      b = find("candidate");
    if (
      a &&
      b &&
      typeof a.fixtureHash === "string" &&
      Number.isFinite(a.noiseSeed) &&
      Number.isFinite(a.firstFrameMs) &&
      Number.isFinite(b.firstFrameMs) &&
      a.fixtureHash === b.fixtureHash &&
      a.noiseSeed === b.noiseSeed
    )
      complete.push([a, b]);
  }
  const referenceMs = median(complete.map(([a]) => a.firstFrameMs));
  const candidateMs = median(complete.map(([, b]) => b.firstFrameMs));
  function singleModeMedian(mode) {
    if (
      (variants.reference.mode === mode) ===
      (variants.candidate.mode === mode)
    )
      return null;
    return round(variants.reference.mode === mode ? referenceMs : candidateMs);
  }
  const pairedMetrics = {};
  for (const name of [
    "firstFrameMs",
    "inputToDisplayMs",
    "presentedFps",
    "longestGapMs",
    "gapsOver500ms",
  ]) {
    const observations = complete.filter(
      ([a, b]) => Number.isFinite(a[name]) && Number.isFinite(b[name]),
    );
    pairedMetrics[name] = {
      pairs: observations.length,
      referenceMedian: round(median(observations.map(([a]) => a[name]))),
      candidateMedian: round(median(observations.map(([, b]) => b[name]))),
      medianPairedDelta: round(
        median(observations.map(([a, b]) => b[name] - a[name])),
      ),
    };
  }
  return {
    intendedAttempts: report.runs.length,
    activated: report.runs.filter((x) => x.ok).length,
    completePairs: complete.length,
    pairedMetrics,
    referenceVariant: variants.reference.label,
    candidateVariant: variants.candidate.label,
    referenceMedianMs: round(referenceMs),
    candidateMedianMs: round(candidateMs),
    eagerMedianMs: singleModeMedian("eager"),
    progressiveMedianMs: singleModeMedian("progressive"),
    reductionInMediansPct:
      referenceMs > 0 ? round(100 * (1 - candidateMs / referenceMs)) : null,
    medianPairedReductionPct: round(
      median(
        complete.map(([a, b]) => 100 * (1 - b.firstFrameMs / a.firstFrameMs)),
      ),
    ),
    note: "Session first frame includes admission, signaling and generation. Runs contain a separate browser interval starting when WMA negotiation begins. An operator must verify warm capacity for a warm-run claim.",
  };
}
async function save() {
  report.summary = summarize();
  await writeFile(output + ".tmp", JSON.stringify(report, null, 2) + "\n", {
    mode: 0o600,
  });
  await rename(output + ".tmp", output);
}
const browser = await chromium.launch({
  headless: !opts.headed,
  ...(opts.channel ? { channel: opts.channel } : {}),
  args: [
    "--autoplay-policy=no-user-gesture-required",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
  ],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
});
const page = await context.newPage();
page.setDefaultTimeout(20_000);
const phase = () => page.evaluate(() => window.worldDiagnostics?.().phase);
report.browserVersion = browser.version();
async function release() {
  try {
    if (
      [
        "admission",
        "preparing",
        "opening",
        "connecting",
        "rendering",
        "playing",
      ].includes(await phase())
    ) {
      await page.locator("#enter").click({ timeout: 4000 });
      await page.waitForFunction(
        () => ["failed", "ended"].includes(window.worldDiagnostics?.().phase),
        {},
        { timeout: 12000 },
      );
    }
  } catch {
    /* Closing the context also disconnects the peer. Leases have an expiry. */
  }
}
let stopping = false;
process.on("SIGINT", async () => {
  if (stopping) return;
  stopping = true;
  await release();
  await browser.close();
  process.exit(130);
});

async function login() {
  await page.goto(url.href);
  if (new URL(page.url()).origin !== url.origin)
    throw Error("The preview redirected to a different origin.");
  // Let the app establish its device cookie before submitting an invite.
  // A second simultaneous config request can bind the invite to another cookie.
  const invite = page.locator("#invite");
  const enter = page.locator("#enter:enabled");
  await invite.or(enter).first().waitFor();
  if (await invite.isVisible()) {
    const code = process.env.PREVIEW_INVITE;
    if (!code) throw Error("Set PREVIEW_INVITE privately.");
    await invite.fill(code);
    await invite.press("Enter");
    await enter.waitFor();
  }
}
const photos = ["pine-heath.jpg", "moonlake.jpg", "autumn-road.jpg"];
async function makeFixture(index) {
  const name = photos[index % photos.length];
  const bytes = await readFile(
    new URL("../web/public/assets/" + name, import.meta.url),
  );
  const data = await page.evaluate(
    async ({ base, index }) => {
      const source = await createImageBitmap(
        await (await fetch("data:image/jpeg;base64," + base)).blob(),
      );
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 352;
      const ctx = canvas.getContext("2d");
      const zoom = 1.06 + 0.017 * (index % 12),
        scale = zoom * Math.max(640 / source.width, 352 / source.height);
      const w = source.width * scale,
        h = source.height * scale;
      ctx.drawImage(
        source,
        (640 - w) * ((index * 0.379 + 0.14) % 1),
        (352 - h) * ((index * 0.527 + 0.29) % 1),
        w,
        h,
      );
      source.close();
      const thumbnail = document.createElement("canvas");
      thumbnail.width = 24;
      thumbnail.height = 12;
      const small = thumbnail.getContext("2d");
      small.drawImage(canvas, 0, 16, 640, 336, 0, 0, 24, 12);
      const rgba = small.getImageData(0, 0, 24, 12).data;
      return {
        jpeg: canvas.toDataURL("image/jpeg", 0.84).split(",")[1],
        luma: Array.from(
          { length: 24 * 12 },
          (_, i) =>
            rgba[4 * i] * 0.2126 +
            rgba[4 * i + 1] * 0.7152 +
            rgba[4 * i + 2] * 0.0722,
        ),
      };
    },
    { base: bytes.toString("base64"), index },
  );
  const buffer = Buffer.from(data.jpeg, "base64");
  return {
    buffer,
    luma: data.luma,
    hash: createHash("sha256").update(buffer).digest("hex").slice(0, 16),
  };
}

// Independently count displayed frames in the foreground and sample their content.
// Only derived numbers leave the process. Scene comparisons omit the debug watermark.
async function watchVideo() {
  await page.evaluate(() => {
    const video = document.querySelector("#video");
    if (!video?.requestVideoFrameCallback)
      throw Error("Frame callbacks unavailable");
    const strip = document.createElement("canvas");
    strip.width = 192;
    strip.height = 1;
    const marker = strip.getContext("2d", { willReadFrequently: true });
    const small = document.createElement("canvas");
    small.width = 24;
    small.height = 12;
    const picture = small.getContext("2d", { willReadFrequently: true });
    const data = {
      times: [],
      pictures: {},
      hidden: false,
      keydown: null,
      firstKeyMs: null,
    };
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.code === "ArrowRight" && data.keydown === null)
          data.keydown = e.timeStamp;
      },
      { capture: true },
    );
    window.__worldBench = data;
    const targets = [0, 2, 4];
    let origin = null,
      generation = null;
    function receive(now, meta) {
      video.requestVideoFrameCallback(receive);
      if (document.hidden) {
        data.hidden = true;
        return;
      }
      if (
        video.videoWidth < 192 ||
        (generation === null && !window.worldDiagnostics().configured)
      )
        return;
      marker.drawImage(video, 0, 5, 192, 1, 0, 0, 192, 1);
      const rgba = marker.getImageData(0, 0, 192, 1).data;
      let code = 0;
      for (let bit = 0; bit < 24; bit++) {
        const i = (bit * 8 + 4) * 4;
        code =
          code * 2 + Number((rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3 > 125);
      }
      if (code >>> 20 !== 10) return;
      const epoch = (code >>> 16) & 15;
      if (generation === null) generation = epoch;
      if (epoch !== generation) return;
      const timestamp = meta.expectedDisplayTime || now;
      if (
        (code & 65535) === 1 &&
        data.keydown !== null &&
        data.firstKeyMs === null &&
        timestamp >= data.keydown
      ) {
        data.firstKeyMs = timestamp - data.keydown;
      }
      if (origin === null) origin = meta.mediaTime;
      const at = meta.mediaTime - origin;
      data.times.push(timestamp);
      for (const target of targets) {
        if (at < target || String(target) in data.pictures) continue;
        picture.drawImage(
          video,
          0,
          16,
          video.videoWidth,
          video.videoHeight - 16,
          0,
          0,
          24,
          12,
        );
        const pixels = picture.getImageData(0, 0, 24, 12).data;
        data.pictures[target] = {
          time: at,
          sequence: code & 65535,
          luma: Array.from(
            { length: 288 },
            (_, i) =>
              pixels[i * 4] * 0.2126 +
              pixels[i * 4 + 1] * 0.7152 +
              pixels[i * 4 + 2] * 0.0722,
          ),
        };
      }
    }
    video.requestVideoFrameCallback(receive);
  });
}
function mae(a, b) {
  if (!a || a.length !== b?.length) return null;
  return round(a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length);
}
function correlation(a, b) {
  if (!a || a.length !== b?.length) return null;
  const avg = (x) => x.reduce((s, v) => s + v, 0) / x.length,
    ma = avg(a),
    mb = avg(b);
  const cov = a.reduce((s, v, i) => s + (v - ma) * (b[i] - mb), 0);
  const norm = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0));
  return round(cov / (norm(a.map((x) => x - ma)) * norm(b.map((x) => x - mb))));
}
const num = (n) =>
  typeof n === "number" && Number.isFinite(n) ? round(n) : null;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function failureTrace(snapshot) {
  const names = new Set([
    "Enter",
    "Session admitted",
    "Preparing GPU",
    "Starting WMA connection",
    "Runner accepted session",
    "Video track received",
    "Starting image queued",
    "World configured",
    "First displayed frame",
    "Server response",
    "Session failed",
    "Runner reported a world error",
    "Model reached final frame",
  ]);
  return (snapshot?.trace || [])
    .filter((row) => names.has(row.event))
    .map((row) => ({
      ms: num(row.ms),
      event: row.event,
      ...(row.event === "Server response" && /^HTTP \d{3}$/.test(row.detail)
        ? { status: row.detail }
        : {}),
    }));
}
async function visit(pair, arm, turn = true) {
  const { mode, lead, label } = variants[arm];
  const noiseSeed = 16001 + pair;
  const row = {
    pair,
    arm,
    variant: label,
    mode,
    lead,
    noiseSeed,
    startedUtc: new Date().toISOString(),
    ok: false,
  };
  let stage = "navigation";
  try {
    const route = new URL(url);
    route.search = new URLSearchParams({
      debug: "1",
      mode,
      ...(lead === null ? {} : { lead: String(lead) }),
      noiseSeed: String(noiseSeed),
      ...(opts.relay ? { relay: "1" } : {}),
    });
    await page.goto(route.href);
    await page.bringToFront();
    await page.waitForFunction(
      () => typeof window.worldDiagnostics === "function",
    );
    stage = "upload";
    const fixture = await makeFixture(pair);
    row.fixtureHash = fixture.hash;
    await page.locator("input[type=file]").setInputFiles({
      name: "study.jpg",
      mimeType: "image/jpeg",
      buffer: fixture.buffer,
    });
    await page.getByText("Your image", { exact: true }).first().waitFor();
    await watchVideo();
    stage = "entry";
    await page.locator("#enter").click();
    await page.waitForFunction(
      () =>
        ["playing", "failed", "ended"].includes(
          window.worldDiagnostics().phase,
        ),
      {},
      { timeout: 22 * 60_000 },
    );
    let snap = await page.evaluate(() => window.worldDiagnostics());
    if (snap.phase !== "playing" || !Number.isFinite(snap.first))
      return {
        row: {
          ...row,
          failure: "entry",
          terminal: snap.phase,
          events: failureTrace(snap),
        },
      };
    row.firstFrameMs = num(snap.first);
    const started = performance.now();
    stage = "action";
    await delay(1000);
    if (turn) {
      await page.keyboard.down("ArrowRight");
      await delay(2000);
      await page.keyboard.up("ArrowRight");
    }
    await delay(Math.max(0, seconds * 1000 - (performance.now() - started)));
    stage = "observation";
    snap = await page.evaluate(() => window.worldDiagnostics());
    const obs = await page.evaluate(() => window.__worldBench);
    const first = obs.pictures["0"];
    const gaps = obs.times.slice(1).map((t, i) => t - obs.times[i]);
    const elapsed = obs.times.at(-1) - obs.times[0];
    const startWma = snap.trace.find(
      (x) => x.event === "Starting WMA connection",
    );
    const sawFirstKey = Number.isFinite(obs.firstKeyMs);
    const preparing = snap.trace.find((x) => x.event === "Preparing GPU");
    Object.assign(row, {
      ok:
        snap.phase === "playing" &&
        !!first &&
        !obs.hidden &&
        (!turn || sawFirstKey),
      controlVerified: turn ? sawFirstKey : null,
      inputToDisplayMs: num(obs.firstKeyMs),
      latestMarkedInputMs: num(snap.latency),
      wmaToFirstFrameMs: startWma ? num(snap.first - startWma.ms) : null,
      observedFrames: obs.times.length,
      playableObservationMs: num(elapsed),
      presentedFps: elapsed > 0 ? round((1000 * gaps.length) / elapsed) : null,
      longestGapMs: gaps.length ? round(Math.max(...gaps)) : null,
      gapsOver500ms: gaps.filter((t) => t > 500).length,
      hidden: obs.hidden,
      firstFrameSeedLumaCorrelation: correlation(first?.luma, fixture.luma),
      firstFrameSeedLumaMae: mae(first?.luma, fixture.luma),
      readinessWaitMs:
        preparing && startWma ? num(startWma.ms - preparing.ms) : null,
      runnerTimings: snap.trace
        .filter((x) => ["prepare world", "generate chunk"].includes(x.event))
        .map((x) => ({
          stage: x.event,
          msFromEnter: num(x.ms),
          measurement: /^[0-9. smMiB·input]+$/.test(x.detail ?? "")
            ? x.detail
            : null,
        })),
    });
    if (!row.ok)
      row.failure =
        turn && !sawFirstKey ? "input_marker_missing" : "presentation";
    return { row, pictures: obs.pictures };
  } catch (err) {
    const snapshot = await page
      .evaluate(() => window.worldDiagnostics?.())
      .catch(() => null);
    return {
      row: {
        ...row,
        failure: stage,
        events: failureTrace(snapshot),
        reason:
          err.name === "TimeoutError" ? "timeout" : "browser_or_contract_error",
      },
    };
  } finally {
    await release();
  }
}
async function checkControls() {
  const steady = await visit(900, "candidate", false),
    turn = await visit(900, "candidate", true);
  return {
    steady: steady.row,
    turn: turn.row,
    comparison: [0, 2, 4].map((target) => {
      const a = steady.pictures?.[target],
        b = turn.pictures?.[target];
      return {
        targetMediaSeconds: target,
        steadyMediaSeconds: num(a?.time),
        turnMediaSeconds: num(b?.time),
        turnInputSequence: b?.sequence ?? null,
        lumaMae:
          a && b && Math.abs(a.time - b.time) <= 0.15
            ? mae(a.luma, b.luma)
            : null,
      };
    }),
    note: "Same image and noise seed. The browser sends the turn after the first displayed frame. The GPU may sample it on different chunks. Encoded video and capture timing also affect luma differences. Use fixed-chunk model output plus visual review to verify steering direction.",
  };
}
try {
  await login();
  let failures = 0;
  await save();
  for (let pair = 0; pair < pairs; pair++) {
    const order = settings.candidateOnly
      ? ["candidate"]
      : pair % 2
        ? ["candidate", "reference"]
        : ["reference", "candidate"];
    for (const arm of order) {
      if (report.runs.some((x) => x.pair === pair && x.arm === arm)) continue;
      const { row } = await visit(pair, arm);
      row.finishedUtc = new Date().toISOString();
      report.runs.push(row);
      await save();
      console.log(
        JSON.stringify({
          pair,
          arm,
          mode: row.mode,
          variant: row.variant,
          ok: row.ok,
          firstMs: row.firstFrameMs ?? null,
          failure: row.failure ?? null,
          control: row.controlVerified ?? null,
        }),
      );
      failures = row.ok ? 0 : failures + 1;
      if (failures >= 2)
        throw Error(
          "Two consecutive visits failed. Inspect the app before continuing.",
        );
    }
  }
  if (opts["control-check"] && !report.controls) {
    report.controls = await checkControls();
    await save();
  }
  console.log(JSON.stringify(report.summary));
} finally {
  await release();
  await browser.close();
}
