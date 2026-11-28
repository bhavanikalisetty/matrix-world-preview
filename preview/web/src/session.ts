import { fal } from "@fal-ai/client";
import { wma } from "@fal-ai/client/realtime/wma";
import { formatElapsed, readMarker, type Scene } from "./media";

fal.config({ proxyUrl: "/api/fal/proxy" });
export type Mode = "default" | "eager" | "progressive" | "prefill";
export type Options = {
  debug: boolean;
  relay: boolean;
  mode: Mode;
  noiseSeed?: number;
  lead?: number;
};
type Phase =
  | "idle"
  | "admission"
  | "preparing"
  | "opening"
  | "connecting"
  | "rendering"
  | "playing"
  | "closing"
  | "ended"
  | "failed";
type TraceFields = {
  generation?: number;
  inputSequence?: number;
  stageMs?: number;
  allocatedGpuMiB?: number;
};
type Trace = {
  ms: number;
  event: string;
  detail?: string;
  fields?: TraceFields;
};
export type Snapshot = {
  phase: Phase;
  readinessCheck: "queued" | "running" | "retrying" | null;
  progress: { generated: number; limit: number } | null;
  supportCode: string | null;
  previousVisit: string | null;
  playbackTotals: { total: number; dropped: number } | null;
  source: "personal image" | "bundled image" | null;
  settings: Options | null;
  message: string;
  trace: Trace[];
  first: number | null;
  fps: number | null;
  gap: number | null;
  latency: number | null;
  route: string;
  configured: boolean;
  blockedPlay: boolean;
  hasVideo: boolean;
  hasPlayed: boolean;
  inspecting: boolean;
  start: number;
  gpuReadyAt: number | null;
  endedAt: number | null;
  skippedCallbacks: number;
};
function getLastVisit(): string | null {
  try {
    return (
      sessionStorage.getItem("world-preview.last-visit")?.slice(0, 320) || null
    );
  } catch {
    return null;
  }
}

function initial(): Snapshot {
  return {
    phase: "idle",
    readinessCheck: null,
    progress: null,
    supportCode: null,
    previousVisit: getLastVisit(),
    playbackTotals: null,
    source: null,
    settings: null,
    message: "",
    trace: [],
    first: null,
    fps: null,
    gap: null,
    latency: null,
    route: "Unknown",
    configured: false,
    blockedPlay: false,
    hasVideo: false,
    hasPlayed: false,
    inspecting: false,
    start: 0,
    gpuReadyAt: null,
    endedAt: null,
    skippedCallbacks: 0,
  };
}
// Infer the concrete WMA session directly from the pinned extension.
const openWma = (
  appId: string,
  options: Parameters<typeof fal.realtime.open>[1] & {
    negotiationTimeoutMs: number;
    iceTransportPolicy: RTCIceTransportPolicy;
  },
) => fal.realtime.open(wma(appId), { ...options, receive: ["video"] });

type Attempt = {
  id: string;
  controller: AbortController;
  session?: ReturnType<typeof openWma>;
  options: Options;
  generation: number | null;
  pendingReset: boolean;
  nextSeq: number;
  sceneName: string;
  inputs: Map<number, number>;
  frames: { time: number; counter: number }[];
  last: number | null;
  lastCounter: number | null;
  skipped: number;
  max: number;
  first: number | null;
  firstInput: boolean;
  lastPaint: number;
  frameCallback?: number;
  heartbeat?: ReturnType<typeof setInterval>;
  stageTimer?: ReturnType<typeof setTimeout>;
  dataTimer?: ReturnType<typeof setTimeout>;
  pixel?: CanvasRenderingContext2D;
  seenProgress: Set<string>;
};

class ApiError extends Error {
  constructor(readonly status: number) {
    super("HTTP " + status);
  }
}
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) throw new ApiError(response.status);
  return (response.status === 204 ? {} : await response.json()) as T;
}
function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted)
      return reject(new DOMException("Aborted", "AbortError"));
    const cancel = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal.addEventListener("abort", cancel, { once: true });
  });
}
const progress: Record<string, string> = {
  "ice-servers": "ICE servers",
  "ice-gathering": "ICE gathering",
  "network-path": "Network path",
  "connection-state": "WebRTC connection",
  bridge: "WMA bridge",
};
const num = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
function safeKey(value: unknown, max = 45): string {
  return typeof value === "string" &&
    value.length <= max &&
    /^[a-zA-Z0-9_ -]+$/.test(value)
    ? value
    : "";
}

export class WorldSession {
  private state = initial();
  private listeners = new Set<() => void>();
  private current: Attempt | null = null;
  video: HTMLVideoElement | null = null;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.state;
  private update(patch: Partial<Snapshot>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }
  private log(event: string, detail?: string, fields?: TraceFields) {
    const entry = {
      ms: Math.max(0, Math.round(performance.now() - this.state.start)),
      event,
      ...(detail ? { detail } : {}),
      ...(fields ? { fields } : {}),
    };
    // Bound a long session while retaining admission and first playback.
    const events =
      this.state.trace.length < 240
        ? this.state.trace
        : [...this.state.trace.slice(0, 40), ...this.state.trace.slice(-199)];
    this.update({ trace: [...events, entry] });
  }
  private is(a: Attempt) {
    return this.current === a && !a.controller.signal.aborted;
  }
  async enter(appId: string, scene: Scene, options: Options) {
    if (this.current || this.state.phase === "closing") return;
    const a: Attempt = {
      id: crypto.randomUUID(),
      controller: new AbortController(),
      options,
      generation: null,
      pendingReset: false,
      nextSeq: 0,
      sceneName: scene.encoded ? "Your image" : scene.name,
      inputs: new Map(),
      frames: [],
      last: null,
      lastCounter: null,
      skipped: 0,
      max: 0,
      first: null,
      firstInput: false,
      lastPaint: 0,
      seenProgress: new Set(),
    };
    this.current = a;
    this.update({
      ...initial(),
      phase: "admission",
      source: scene.encoded ? "personal image" : "bundled image",
      settings: { ...options },
      start: performance.now(),
      message: "Checking for a session slot…",
    });
    this.log("Enter", scene.encoded ? "Personal image" : scene.name);
    const signal = a.controller.signal;
    try {
      const result = await api<{ state?: string }>("/api/admit", {
        method: "POST",
        body: JSON.stringify({ attemptId: a.id }),
        signal,
      });
      if (!this.is(a)) return;
      this.log("Session admitted");
      if (result.state === "preparing") {
        this.update({
          phase: "preparing",
          message: "Preparing the GPU. You can cancel and return.",
        });
        this.log("Preparing GPU");
        const startedPolling = performance.now(),
          deadline = startedPolling + 20 * 60_000;
        let missedPolls = 0;
        while (this.is(a)) {
          if (performance.now() > deadline)
            throw new Error("readiness_timeout");
          try {
            const ready = await api<{
              state: string;
              check?: "queued" | "running";
            }>("/api/ready", {
              signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
            });
            if (!this.is(a)) return;
            if (ready.check !== this.state.readinessCheck)
              this.update({ readinessCheck: ready.check ?? null });
            if (missedPolls) {
              this.log(
                "Readiness check restored",
                missedPolls + " delayed checks",
              );
              missedPolls = 0;
            }
            if (ready.state === "ready") {
              this.log("GPU ready");
              break;
            }
            if (ready.state !== "preparing")
              throw new Error("readiness_failed");
          } catch (error) {
            if (!this.is(a)) return;
            const transient =
              error instanceof TypeError ||
              (error instanceof DOMException &&
                error.name === "TimeoutError") ||
              (error instanceof ApiError &&
                [408, 502, 503, 504].includes(error.status));
            if (!transient) throw error;
            if (++missedPolls === 1) {
              this.update({ readinessCheck: "retrying" });
              this.log("Readiness check delayed", "Retrying this visit");
            }
          }
          await sleep(
            performance.now() - startedPolling > 30_000 ? 4_000 : 2_000,
            signal,
          );
        }
      }
      if (!this.is(a)) return;
      this.log("Starting WMA connection");
      this.update({
        phase: "opening",
        gpuReadyAt: performance.now(),
        message: "Opening the connection to the runner…",
      });
      // Keep the ticket alive through negotiation and playback. The initial poll never allocates another GPU.
      a.heartbeat = setInterval(() => {
        void api("/api/ready", { signal }).catch((error) => {
          if (!this.is(a)) return;
          if (
            error instanceof ApiError &&
            [401, 403, 409, 410].includes(error.status)
          )
            void this.close(
              "failed",
              "The session slot expired. Enter again to reconnect.",
            );
        });
      }, 20_000);
      const session = openWma(appId, {
        negotiationTimeoutMs: 60_000,
        iceTransportPolicy: options.relay ? "relay" : "all",
        abortSignal: signal,
        onState: (state) => {
          if (!this.is(a)) return;
          if (state === "live") {
            this.log("Runner accepted session");
            if (!this.state.configured)
              this.update({
                phase: "connecting",
                message: "Connecting video and controls…",
              });
          }
          if (state === "closed")
            void this.close(
              "ended",
              a.stageTimer
                ? "The world reached its 1,437-frame limit. Enter again to start from your image."
                : "Session closed.",
            );
        },
        onError: () => {
          if (this.is(a))
            void this.close(
              "failed",
              "The connection stopped. Enter again to open a fresh session.",
            );
        },
        onDiagnostic: (event) => {
          if (!this.is(a)) return;
          if (event.kind === "progress") {
            const phase = safeKey(event.phase);
            const detail = event.detail;
            const value =
              safeKey(detail?.state) ||
              safeKey(detail?.phase) ||
              safeKey(detail?.source);
            const key = phase + " " + value;
            if (phase && !a.seenProgress.has(key)) {
              a.seenProgress.add(key);
              this.log(progress[phase] ?? phase, value);
            }
          } else
            this.log(
              event.kind === "warning" ? "WebRTC warning" : "WebRTC failure",
            );
        },
        onMedia: (stream) => {
          if (!this.is(a) || !this.video) return;
          this.log("Video track received");
          this.video.srcObject = stream;
          void this.video.play().catch(() => {
            if (this.is(a)) this.update({ blockedPlay: true });
          });
          this.watchFrames(a);
        },
        onData: (raw) => {
          if (this.is(a)) this.receive(a, raw);
        },
      });
      a.session = session;
      session.send({
        type: "setup",
        ...(scene.encoded ? { image: scene.encoded } : { scene: scene.scene }),
        debug: options.debug,
        ...(options.lead === undefined ? {} : { lead: options.lead }),
        ...(options.mode === "default" ? {} : { mode: options.mode }),
        ...(options.noiseSeed === undefined
          ? {}
          : { noiseSeed: options.noiseSeed }),
      });
      this.log("Starting image queued");
      await session.ready;
      if (this.is(a) && !this.state.hasVideo) {
        a.dataTimer = setTimeout(() => {
          if (this.is(a) && !this.state.hasVideo)
            void this.close(
              "failed",
              "No playable frame arrived. Enter again to reconnect.",
            );
        }, 180_000);
      }
    } catch (error) {
      if (!this.is(a)) return;
      let text =
        "Could not open the world. Check your connection and try again.";
      if (error instanceof ApiError) {
        if (error.status === 409 || error.status === 429)
          text = "The runner is in use. Try again when the other session ends.";
        else if (error.status === 401 || error.status === 403)
          text = "Your invite expired. Reload and enter your code.";
        else if (error.status === 503)
          text = "The runner is unavailable. Try again shortly.";
        this.log("Server response", "HTTP " + error.status);
      } else if (
        error instanceof Error &&
        error.message === "readiness_timeout"
      )
        text = "The GPU took too long to start. You can open a fresh session.";
      await this.close("failed", text);
    }
  }
  private receive(a: Attempt, raw: string) {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;
    } catch {
      return;
    }
    if (data.type === "configured" || data.type === "reset_applied") {
      a.generation = num(data.generation) ? data.generation : null;
      a.pendingReset = false;
      this.log(
        data.type === "configured" ? "World configured" : "World restarted",
        a.generation === null ? undefined : "Generation " + a.generation,
      );
      this.update({
        configured: true,
        ...(!this.state.hasVideo
          ? {
              phase: "rendering" as const,
              message: "Rendering the first frame…",
            }
          : {}),
      });
    } else if (data.type === "session_reference") {
      const code = data.support_code;
      if (
        !this.state.supportCode &&
        typeof code === "string" &&
        /^[a-f0-9]{12}$/.test(code)
      ) {
        this.update({ supportCode: code });
        this.log("Support code", code);
      }
    } else if (data.type === "world_progress") {
      if (
        a.pendingReset ||
        a.generation !== data.generation ||
        !num(data.generated) ||
        !num(data.limit) ||
        !Number.isInteger(data.generated) ||
        !Number.isInteger(data.limit) ||
        data.limit <= 0 ||
        data.generated < (this.state.progress?.generated ?? 0) ||
        data.generated > data.limit
      )
        return;
      this.update({
        progress: { generated: data.generated, limit: data.limit },
      });
    } else if (data.type === "trace") {
      const stage = safeKey(data.stage);
      if (!stage) return;
      const values: string[] = [];
      if (num(data.ms)) values.push(formatElapsed(data.ms));
      if (num(data.gpu_mib))
        values.push(Math.round(data.gpu_mib) + " MiB allocated");
      if (num(data.sequence)) values.push("input " + data.sequence);
      this.log(stage.replace(/_/g, " "), values.join(" · "), {
        ...(num(data.generation) ? { generation: data.generation } : {}),
        ...(num(data.sequence) ? { inputSequence: data.sequence } : {}),
        ...(num(data.ms) ? { stageMs: data.ms } : {}),
        ...(num(data.gpu_mib) ? { allocatedGpuMiB: data.gpu_mib } : {}),
      });
    } else if (data.type === "stream_exhausted") {
      this.log("Model reached final frame");
      a.stageTimer = setTimeout(() => {
        if (this.is(a))
          void this.close(
            "ended",
            "The world reached its 1,437-frame limit. Enter again to start from your image.",
          );
      }, 500);
    } else if (data.type === "error") {
      this.log("Runner reported a world error");
      void this.close(
        "failed",
        "The runner could not prepare this world. Try a different image or start again.",
      );
    }
  }
  private watchFrames(a: Attempt) {
    const video = this.video;
    if (
      !video ||
      a.frameCallback !== undefined ||
      typeof video.requestVideoFrameCallback !== "function"
    )
      return;
    if (a.options.debug) {
      const canvas = document.createElement("canvas");
      canvas.width = 192;
      canvas.height = 1;
      a.pixel =
        canvas.getContext("2d", { willReadFrequently: true }) ?? undefined;
    }
    const frame = (now: number, meta: VideoFrameCallbackMetadata) => {
      if (!this.is(a)) return;
      const timestamp = Number.isFinite(meta.expectedDisplayTime)
        ? meta.expectedDisplayTime
        : now;
      if (!document.hidden && this.state.configured && !a.pendingReset) {
        let valid = true;
        // Only the first frame of a generation and pending inputs need a pixel readback.
        if (a.pixel && (!this.state.hasVideo || a.inputs.size > 0)) {
          let marker: ReturnType<typeof readMarker> = null;
          if (video.videoWidth >= 192) {
            a.pixel.drawImage(video, 0, 5, 192, 1, 0, 0, 192, 1);
            marker = readMarker(a.pixel.getImageData(0, 0, 192, 1).data);
          }
          valid =
            !!marker &&
            a.generation !== null &&
            marker.generation === (a.generation & 15);
          if (valid && marker && a.inputs.has(marker.sequence)) {
            const delay = timestamp - a.inputs.get(marker.sequence)!;
            // A sampled command can supersede earlier commands between two chunks.
            // Map insertion order also holds across the 16-bit wire sequence wrap.
            for (const pending of a.inputs.keys()) {
              a.inputs.delete(pending);
              if (pending === marker.sequence) break;
            }
            if (delay >= 0) {
              this.update({ latency: delay });
              this.log(
                "Input displayed",
                "Input " + marker.sequence + " · " + formatElapsed(delay),
              );
            }
          }
        }
        if (valid) this.observeFrame(a, timestamp, meta.presentedFrames);
      }
      a.frameCallback = video.requestVideoFrameCallback(frame);
    };
    a.frameCallback = video.requestVideoFrameCallback(frame);
  }
  private observeFrame(a: Attempt, timestamp: number, counter: number) {
    if (a.first === null) {
      a.first = timestamp;
      clearTimeout(a.dataTimer);
      this.log(
        "First displayed frame",
        Math.round(timestamp - this.state.start) + " ms",
      );
      this.update({
        phase: "playing",
        first: timestamp - this.state.start,
        hasPlayed: true,
        hasVideo: true,
        message: "You’re in. Look around.",
      });
    }
    if (a.last !== null && a.lastCounter !== null) {
      const advance = counter - a.lastCounter;
      if (advance === 1) a.max = Math.max(a.max, timestamp - a.last);
      else if (advance > 1) a.skipped += advance - 1;
    }
    a.last = timestamp;
    a.lastCounter = counter;
    if (!this.state.hasVideo)
      this.update({
        phase: "playing",
        hasVideo: true,
        message: "World restarted. Look around.",
      });
    a.frames = a.frames.filter((point) => timestamp - point.time <= 2000);
    a.frames.push({ time: timestamp, counter });
    if (timestamp - a.lastPaint > 200 && a.frames.length > 1) {
      const first = a.frames[0];
      const fps = (1000 * (counter - first.counter)) / (timestamp - first.time);
      this.update({ fps, gap: a.max || null, skippedCallbacks: a.skipped });
      a.lastPaint = timestamp;
    }
  }
  playbackStarted() {
    const a = this.current;
    if (!a || !this.video) return;
    this.update({ blockedPlay: false });
    this.checkFallbackPlayback();
  }
  checkFallbackPlayback() {
    const video = this.video;
    if (
      !this.current ||
      !video ||
      typeof video.requestVideoFrameCallback === "function" ||
      video.paused ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      !this.state.configured ||
      this.state.hasVideo ||
      this.current.pendingReset
    )
      return;
    clearTimeout(this.current.dataTimer);
    this.log("Playback started", "Frame callbacks unavailable");
    this.update({
      phase: "playing",
      hasVideo: true,
      hasPlayed: true,
      message: "You’re in. Frame timing is unavailable in this browser.",
    });
  }
  checkPlaybackClock() {
    const a = this.current;
    if (
      a?.last &&
      this.state.hasVideo &&
      !document.hidden &&
      performance.now() - a.last > 2000 &&
      this.state.fps !== 0
    )
      this.update({ fps: 0 });
  }
  visibilityChanged() {
    const a = this.current;
    if (!a) return;
    a.last = null;
    a.lastCounter = null;
    a.frames = [];
    if (document.hidden)
      this.log(
        "Tab hidden",
        "Demo page in background. Frame-gap timing paused.",
      );
    else
      this.log(
        "Tab visible",
        "Demo page back in view. Frame-gap timing resumed.",
      );
  }
  controls(active: string[], activated: string[]) {
    const a = this.current;
    if (
      !a?.session ||
      !this.state.configured ||
      !this.state.hasVideo ||
      a.pendingReset
    )
      return;
    const seq = ++a.nextSeq & 65535;
    if (a.options.debug) {
      a.inputs.set(seq, performance.now());
      if (a.inputs.size > 256) a.inputs.delete(a.inputs.keys().next().value!);
    }
    a.session.send({ type: "commands", active, activated, seq });
    if (!a.firstInput || a.options.debug) {
      a.firstInput = true;
      this.log("Control sent", "Input " + seq);
    }
  }
  reset() {
    const a = this.current;
    if (!a?.session || !this.state.configured || a.pendingReset) return;
    a.pendingReset = true;
    a.inputs.clear();
    a.frames = [];
    a.last = null;
    a.lastCounter = null;
    this.update({
      phase: "rendering",
      hasVideo: false,
      configured: false,
      latency: null,
      progress: null,
      message: "Restarting this world…",
    });
    a.session.send({ type: "reset" });
    this.log("Restart requested");
  }
  async inspect() {
    const a = this.current;
    if (!a?.session?.session || this.state.inspecting) return;
    this.update({ inspecting: true });
    try {
      const { browser } = await a.session.session.getConnectionInfo();
      if (!this.is(a)) return;
      const path =
        browser.available && typeof browser.usesTurn === "boolean"
          ? browser.usesTurn
            ? "TURN relay"
            : "Direct"
          : "Unknown";
      const detail =
        path +
        (num(browser.currentRoundTripTimeMs)
          ? " · " + Math.round(browser.currentRoundTripTimeMs) + " ms RTT"
          : "");
      this.update({ route: detail });
      this.log("Network inspection", detail);
    } catch {
      if (this.is(a)) {
        this.update({ route: "Probe unavailable" });
        this.log("Network probe unavailable", "Playback can continue");
      }
    } finally {
      if (this.is(a)) this.update({ inspecting: false });
    }
  }
  async close(phase: "ended" | "failed" = "ended", message = "Session ended.") {
    const a = this.current;
    if (!a) return;
    this.current = null;
    clearInterval(a.heartbeat);
    clearTimeout(a.dataTimer);
    clearTimeout(a.stageTimer);
    this.update({
      phase: "closing",
      endedAt: performance.now(),
      configured: false,
      inspecting: false,
      message: "Releasing the session…",
    });
    this.log(phase === "failed" ? "Session failed" : "Session ended", message);
    const playback = this.video?.srcObject && this.video.getVideoPlaybackQuality?.();
    if (playback && playback.totalVideoFrames > 0) {
      const { totalVideoFrames: total, droppedVideoFrames: dropped } = playback;
      this.update({ playbackTotals: { total, dropped } });
      this.log("Browser playback", total + " total frames · " + dropped + " dropped");
    }
    const receipt = [
      a.sceneName,
      message,
      this.state.supportCode && "Support " + this.state.supportCode,
    ]
      .filter(Boolean)
      .join(" · ");
    try {
      sessionStorage.setItem("world-preview.last-visit", receipt);
    } catch {
      /* Storage is optional. */
    }
    if (a.frameCallback !== undefined)
      this.video?.cancelVideoFrameCallback(a.frameCallback);
    a.controller.abort();
    if (this.video) {
      this.video.srcObject = null;
      this.video.load();
    }
    const release = api("/api/admit", {
      method: "DELETE",
      body: JSON.stringify({ attemptId: a.id }),
      keepalive: true,
      signal: AbortSignal.timeout(5000),
    });
    const [, released] = await Promise.allSettled([
      a.session?.close(),
      release,
    ]);
    if (released.status === "rejected")
      this.log("Release unconfirmed", "The slot has a server-side expiry");
    if (!this.current)
      this.update({ phase, message, blockedPlay: false, hasVideo: false });
  }
}
