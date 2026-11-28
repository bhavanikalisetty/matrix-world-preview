import { RecentUsage } from "./RecentUsage";
import { benchmarkGpuRate, CostBreakdown } from "./CostBreakdown";
import { EntryGuide } from "./EntryGuide";
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { WorldSession, api, type Mode, type Snapshot } from "./session";
import { scenes, prepareImage, formatElapsed, type Scene } from "./media";

const world = new WorldSession();
declare global {
  interface Window {
    worldDiagnostics: () => ReturnType<WorldSession["getSnapshot"]>;
  }
}
// The public browser trace deliberately excludes private images, session IDs and network addresses.
window.worldDiagnostics = () => structuredClone(world.getSnapshot());
const keyMap: Record<string, string> = {
  KeyW: "forward",
  KeyA: "left",
  KeyS: "back",
  KeyD: "right",
  ArrowUp: "look_up",
  ArrowLeft: "look_left",
  ArrowDown: "look_down",
  ArrowRight: "look_right",
};
function isTilt(action: string) {
  return action === "look_up" || action === "look_down";
}
const controls = [
  {
    name: "Move",
    keys: [
      ["W", "forward", "Move forward", "↑"],
      ["A", "left", "Move left", "←"],
      ["S", "back", "Move back", "↓"],
      ["D", "right", "Move right", "→"],
    ],
  },
  {
    name: "Turn left or right",
    keys: [
      ["←", "look_left", "Look left"],
      ["→", "look_right", "Look right"],
    ],
  },
];
const statuses = {
  idle: "Standby",
  admission: "Requesting slot",
  preparing: "Preparing GPU",
  opening: "Opening",
  connecting: "Connecting",
  rendering: "Rendering",
  playing: "Live",
  closing: "Releasing",
  ended: "Ended",
  failed: "Try again",
};
type Config = { appId: string; enabled: boolean; requiresInvite?: boolean };
function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Icon({
  name,
}: {
  name:
    | "expand"
    | "frame"
    | "close"
    | "enter"
    | "restart"
    | "upload"
    | "external"
    | "globe";
}) {
  const paths = {
    expand: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
    frame: "M3 8h4l2-3h6l2 3h4v12H3z M15 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    close: "M6 6l12 12M18 6 6 18",
    enter: "m8 5 10 7-10 7z",
    restart: "m3 9 3-4m-3 4 5 1m-5-1a8 8 0 1 1 2 9",
    upload: "M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4",
    external: "M6 18 18 6M6 6h12v12",
    globe:
      "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18m-9-9c5 5 5 13 0 18-5-5-5-13 0-18z",
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
function metricValue(value: number | null, unit: "time" | "rate") {
  if (value === null) return "—";
  return unit === "rate" ? value.toFixed(1) + " FPS" : formatElapsed(value);
}
const entrySteps = [
  "Session slot",
  "GPU setup",
  "Video connection",
  "First frame",
];
const entryStage = {
  admission: 0,
  preparing: 1,
  opening: 2,
  connecting: 2,
  rendering: 3,
} as const;
function Startup({
  snapshot,
  elapsed,
}: {
  snapshot: Snapshot;
  elapsed: number;
}) {
  const phase = snapshot.phase;
  if (!(phase in entryStage)) return null;
  const step = entryStage[phase as keyof typeof entryStage];
  const restarting = snapshot.hasPlayed;
  const titles = [
    "Reserving your session",
    "Preparing the GPU",
    "Connecting the stream",
    restarting ? "Restarting your world" : "Rendering your first frame",
  ];
  const detail = [
    "Checking for an available session.",
    snapshot.readinessCheck === "retrying"
      ? "Rechecking the runner. Your session is still reserved."
      : snapshot.readinessCheck === "running"
        ? "The GPU is starting. We’ll connect you when the model is ready."
        : snapshot.readinessCheck === "queued"
          ? "Waiting for the GPU. Starting from cold can take several minutes."
          : "Starting a cold GPU can take several minutes.",
    "Opening the WebRTC connection for video and controls.",
    "Waiting for the model’s next frame to reach your screen.",
  ][step];
  return (
    <>
      <div className="startup-heading" role="status" aria-atomic="true">
        <h2 id="setup-title">{titles[step]}</h2>
        <p>
          {snapshot.blockedPlay
            ? "Press Play video to start playback."
            : detail}
        </p>
      </div>
      <ol className="entry-steps" aria-label="Session startup">
        {entrySteps.map((name, i) => (
          <li
            key={name}
            data-state={i < step ? "done" : i === step ? "current" : "waiting"}
            aria-current={i === step ? "step" : undefined}
          >
            <i aria-hidden="true">{i < step ? "✓" : ""}</i>
            <span>{name}</span>
          </li>
        ))}
      </ol>
      <div className="entry-clock">
        <span>Time since entry</span>
        <time aria-live="off" dateTime={`PT${elapsed}S`}>
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
        </time>
      </div>
      <p className="entry-hint">You can steer once the first frame appears.</p>
    </>
  );
}
function App() {
  const snap = useSyncExternalStore(world.subscribe, world.getSnapshot);
  const [config, setConfig] = useState<Config | null>(null),
    [configError, setConfigError] = useState(false);
  const [scene, setScene] = useState<Scene>(scenes[0]),
    [custom, setCustom] = useState<Scene | null>(null);
  const [fileError, setFileError] = useState(""),
    [loadingImage, setLoadingImage] = useState(false);
  const query = useRef(new URLSearchParams(location.search)).current;
  const [debug, setDebug] = useState(query.get("debug") === "1"),
    [relay, setRelay] = useState(query.get("relay") === "1");
  const [mode, setMode] = useState<Mode>(
    ["eager", "progressive", "prefill"].includes(query.get("mode") ?? "")
      ? (query.get("mode") as Mode)
      : "default",
  );
  const [invite, setInvite] = useState(""),
    [authNote, setAuthNote] = useState(""),
    [checkingInvite, setCheckingInvite] = useState(false);
  const [elapsed, setElapsed] = useState(0),
    [held, setHeld] = useState<string[]>([]);
  const [allowTilt, setAllowTilt] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [postcardSaved, setPostcardSaved] = useState(false);
  const stage = useRef<HTMLDivElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    pressed = useRef(new Map<string, string>());
  const serial = useRef(0),
    active = !["idle", "ended", "failed"].includes(snap.phase),
    busy = active || loadingImage;
  const canMove = snap.phase === "playing" && snap.hasVideo && snap.configured;
  const starting = snap.phase in entryStage;
  const editable = !active && !loadingImage;
  const options = {
    debug,
    relay,
    mode,
    ...(["3", "6", "12"].includes(query.get("lead") ?? "")
      ? { lead: Number(query.get("lead")) }
      : {}),
    ...(/^\d{1,9}$/.test(query.get("noiseSeed") ?? "")
      ? { noiseSeed: Number(query.get("noiseSeed")) }
      : {}),
  };

  async function expandViewport() {
    const surface = stage.current?.closest<HTMLElement>(".workspace");
    if (!surface) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (expanded) {
      setExpanded(false);
      return;
    }
    if (surface.requestFullscreen) {
      try {
        await surface.requestFullscreen();
        return;
      } catch {}
    }
    setExpanded(true);
  }
  useEffect(() => {
    const change = () => setExpanded(!!document.fullscreenElement);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    document.addEventListener("fullscreenchange", change);
    addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      removeEventListener("keydown", escape);
    };
  }, []);
  async function loadConfig() {
    try {
      const value = await api<Config>("/api/config");
      if (typeof value.enabled !== "boolean") throw Error();
      setConfig(value);
      setConfigError(false);
    } catch {
      setConfigError(true);
      setConfig(null);
    }
  }
  useEffect(() => {
    void loadConfig();
    const leave = () => {
      void world.close();
    };
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      leave();
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    const update = () => {
      setElapsed(
        Math.max(0, Math.floor((performance.now() - snap.start) / 1000)),
      );
      world.checkPlaybackClock();
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [active, snap.start]);
  function setKey(source: string, action?: string) {
    const previous = new Set(pressed.current.values());
    if (action) {
      if (pressed.current.get(source) === action) return;
      pressed.current.set(source, action);
    } else if (!pressed.current.delete(source)) return;
    const next = [...new Set(pressed.current.values())];
    setHeld(next);
    world.controls(
      next,
      next.filter((value) => !previous.has(value)),
    );
  }
  function clearKeys() {
    if (pressed.current.size) {
      pressed.current.clear();
      setHeld([]);
      world.controls([], []);
    }
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (!canMove || e.metaKey || e.ctrlKey || e.altKey || !keyMap[e.code])
        return;
      if (
        (e.target as HTMLElement).closest(
          "input:not([type=checkbox]), select, textarea, [contenteditable=true], .measurements, .diagnostics, header",
        )
      )
        return;
      if (!allowTilt && isTilt(keyMap[e.code])) {
        if ((e.target as HTMLElement).closest("#stage, .controls"))
          e.preventDefault();
        return;
      }
      e.preventDefault();
      if (!e.repeat) setKey(e.code, keyMap[e.code]);
    }
    function keyup(e: KeyboardEvent) {
      if (pressed.current.has(e.code)) {
        e.preventDefault();
        setKey(e.code);
      }
    }
    function visibility() {
      clearKeys();
      world.visibilityChanged();
    }
    addEventListener("keydown", keydown);
    addEventListener("keyup", keyup);
    addEventListener("blur", clearKeys);
    document.addEventListener("visibilitychange", visibility);
    if (!canMove) clearKeys();
    return () => {
      removeEventListener("keydown", keydown);
      removeEventListener("keyup", keyup);
      removeEventListener("blur", clearKeys);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [canMove, allowTilt]);
  async function choose(file?: File) {
    if (!file || active) return;
    const id = ++serial.current;
    setLoadingImage(true);
    setFileError("");
    try {
      const result = await prepareImage(file);
      if (id === serial.current) {
        setScene(result);
        setCustom(result);
      }
    } catch (error) {
      if (id === serial.current)
        setFileError(
          error instanceof Error ? error.message : "This image could not open.",
        );
    } finally {
      if (id === serial.current) setLoadingImage(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function login(e: React.FormEvent) {
    e.preventDefault();
    setCheckingInvite(true);
    setAuthNote("");
    try {
      await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ code: invite }),
      });
      setInvite("");
      await loadConfig();
    } catch {
      setAuthNote(
        "Could not unlock this session. Check your invite code and try again.",
      );
    } finally {
      setCheckingInvite(false);
    }
  }
  function saveFrame() {
    const v = world.video;
    if (!v?.videoWidth) return;
    const canvas = document.createElement("canvas");
    const border = 16,
      footer = 55;
    canvas.width = v.videoWidth + border * 2;
    canvas.height = v.videoHeight + border + footer;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#f8f5f0";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(v, border, border);
    ctx.fillStyle = "#181419";
    ctx.font = "600 21px Geist, sans-serif";
    ctx.fillText(
      scene.encoded ? "A world of my own" : scene.name,
      border,
      canvas.height - 18,
    );
    ctx.textAlign = "right";
    ctx.font = '12px "Chivo Mono", monospace';
    ctx.fillText("WORLD PREVIEW", canvas.width - border, canvas.height - 20);
    canvas.toBlob(
      (b) => {
        if (b) {
          saveFile(b, "world-postcard.jpg");
          setPostcardSaved(true);
        }
      },
      "image/jpeg",
      0.96,
    );
  }
  useEffect(() => {
    if (!postcardSaved) return;
    const t = setTimeout(() => setPostcardSaved(false), 3000);
    return () => clearTimeout(t);
  }, [postcardSaved]);
  function exportTrace() {
    const trace = {
      model: "Matrix-Game 2.0",
      source: snap.source,
      settings: snap.settings,
      metricBoundary: "browser presentation",
      supportCode: snap.supportCode,
      modelProgress: snap.progress,
      browserPlayback: snap.playbackTotals,
      estimatedGpuUsd,
      gpuEstimateAfterReadinessSeconds: gpuSeconds,
      gpuEstimateRateUsdPerSecond: benchmarkGpuRate,
      firstFrameMs: snap.first,
      displayedFps: snap.fps,
      longestFrameGapMs: snap.gap,
      latestMarkedInputMs: snap.latency,
      skippedFrameCallbacks: snap.skippedCallbacks,
      route: snap.route,
      events: snap.trace,
    };
    saveFile(
      new Blob([JSON.stringify(trace, null, 2)], { type: "application/json" }),
      "world-trace.json",
    );
  }
  function steerButton(
    [key, action, label, touchKey]: string[],
    north = false,
  ) {
    return (
      <button
        type="button"
        key={action}
        className={
          "key " +
          (north ? "north " : "") +
          (held.includes(action) ? "held" : "")
        }
        aria-label={label}
        title={label}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setKey("p" + e.pointerId, action);
        }}
        onPointerUp={(e) => setKey("p" + e.pointerId)}
        onPointerCancel={(e) => setKey("p" + e.pointerId)}
        onLostPointerCapture={(e) => setKey("p" + e.pointerId)}
        onKeyDown={(e) => {
          if (["Space", "Enter"].includes(e.code)) {
            e.preventDefault();
            setKey("button" + action, action);
          }
        }}
        onKeyUp={(e) => {
          if (["Space", "Enter"].includes(e.code)) {
            e.preventDefault();
            setKey("button" + action);
          }
        }}
        onBlur={() => setKey("button" + action)}
      >
        {touchKey ? (
          <>
            <span className="keyboard-key">{key}</span>
            <span className="touch-key" aria-hidden="true">
              {touchKey}
            </span>
          </>
        ) : (
          key
        )}
      </button>
    );
  }
  const sessionMessage =
    snap.message ||
    (configError
      ? "Live sessions need the demo server."
      : config?.requiresInvite
        ? "Enter your invite code to open a session."
        : config?.enabled
          ? "Starting a cold GPU can take several minutes."
          : config
            ? "Live sessions are offline."
            : "Checking the session server…");
  const gpuSeconds =
    snap.gpuReadyAt === null
      ? null
      : Math.max(
          0,
          (snap.endedAt ?? snap.start + elapsed * 1000) - snap.gpuReadyAt,
        ) / 1000;
  const estimatedGpuUsd =
    gpuSeconds === null ? null : gpuSeconds * benchmarkGpuRate;
  const billingWindowEnd =
    snap.endedAt === null
      ? null
      : Math.round(performance.timeOrigin + snap.endedAt);
  const finished = snap.phase === "ended" || snap.phase === "failed";
  const metricState = snap.hasVideo
    ? "Live browser measurements"
    : snap.trace.length
      ? "This session"
      : "Awaiting session";

  return (
    <>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <a className="brand" href="./" aria-label="World Preview home">
            <img src="./assets/aperture.svg" width="29" height="29" alt="" />
            World Preview
          </a>
          <span className="header-divider" aria-hidden="true" />
          <a
            href="https://fal.ai/wma"
            className="platform"
            target="_blank"
            rel="noreferrer"
          >
            Built on{" "}
            <img className="fal-wordmark" src="./assets/fal.svg" alt="fal" />
          </a>
          <a
            className="source"
            href="https://github.com/bhavanikalisetty/matrix-world-preview"
            target="_blank"
            rel="noreferrer"
          >
            Source code <Icon name="external" />
          </a>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <p className="kicker">
              <Icon name="globe" />
              Matrix-Game 2.0
            </p>
            <h1>
              <span>Step into</span> <span>an image</span>
            </h1>
          </div>
          {!active && (
            <div className={"connection " + snap.phase} role="status">
              <span className="status-dot" />
              <span>{statuses[snap.phase]}</span>
            </div>
          )}
        </div>
        <div
          className={[
            "workspace",
            expanded && "expanded",
            active && "in-session",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <section className="viewport-column" aria-label="World viewport">
            <div
              className="stage"
              id="stage"
              ref={stage}
              tabIndex={0}
              aria-label={
                canMove
                  ? "World viewport. Use WASD to move and the left and right arrows to turn."
                  : "World viewport"
              }
            >
              <img
                className="poster"
                src={scene.image}
                alt={scene.name + " starting image"}
              />
              <video
                className={snap.hasVideo ? "visible" : ""}
                id="video"
                ref={(v) => {
                  world.video = v;
                }}
                muted
                playsInline
                autoPlay
                onPlaying={() => world.playbackStarted()}
                onTimeUpdate={() => world.checkFallbackPlayback()}
                aria-label="Live generated world"
              />
              <div className="stage-tags">
                <span className={"type-tag " + (snap.hasVideo ? "on-air" : "")}>
                  <i />
                  {snap.hasVideo ? "Live output" : "Source image"}
                </span>
                {snap.hasVideo && snap.fps !== null && (
                  <span className="live-hud">
                    {snap.fps.toFixed(1)} FPS
                    {snap.latency !== null
                      ? " · " + Math.round(snap.latency) + " ms input"
                      : ""}
                  </span>
                )}
              </div>
              <div className="stage-foot">
                <div className="stage-actions">
                  {postcardSaved && (
                    <span role="status" className="saved-note">
                      Postcard saved
                    </span>
                  )}
                  {snap.hasVideo && (
                    <button
                      className="icon-button"
                      type="button"
                      aria-label="Save a postcard"
                      title="Save this frame as a postcard"
                      onClick={saveFrame}
                    >
                      <Icon name="frame" />
                    </button>
                  )}
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={
                      expanded ? "Restore viewport" : "Expand viewport"
                    }
                    title={expanded ? "Restore viewport" : "Expand viewport"}
                    onClick={() => void expandViewport()}
                  >
                    <Icon name="expand" />
                  </button>
                </div>
              </div>
              {starting &&
                !snap.hasPlayed &&
                !snap.blockedPlay &&
                elapsed >= 3 && <EntryGuide />}
              {snap.blockedPlay && (
                <button
                  className="play"
                  type="button"
                  onClick={() => void world.video?.play().catch(() => {})}
                >
                  Play video
                </button>
              )}
            </div>
            <div className="transport">
              <div className="transport-label">
                <b className="stage-name">{scene.name}</b>
                <span className="stage-format">640 × 352 · WebRTC</span>
              </div>
              {canMove && (
                <button
                  className="text-button"
                  type="button"
                  disabled={!canMove}
                  onClick={() => {
                    clearKeys();
                    world.reset();
                  }}
                >
                  <Icon name="restart" />
                  Restart world
                </button>
              )}
            </div>
          </section>
          <section
            className={"setup" + (starting ? " starting" : "")}
            aria-labelledby="setup-title"
          >
            {starting ? (
              <Startup snapshot={snap} elapsed={elapsed} />
            ) : canMove ? (
              <>
                <h2
                  id="setup-title"
                  className="ready-heading"
                  aria-live="polite"
                >
                  <i aria-hidden="true">✓</i>Ready to play
                </h2>
                <div className="controls">
                  {controls.map((group) => (
                    <div key={group.name} className="control-block">
                      <span>{group.name}</span>
                      <div
                        className={
                          group.name === "Move" ? "key-grid" : "direction-pair"
                        }
                        role="group"
                        aria-label={group.name + " controls"}
                      >
                        {group.keys.map((key, i) =>
                          steerButton(key, group.name === "Move" && i === 0),
                        )}
                      </div>
                    </div>
                  ))}
                  <p className="control-help">
                    <span className="keyboard-key">
                      Hold W to walk forward. Hold ← or → to turn.
                    </span>
                    <span className="touch-key">
                      Press and hold a button to move or turn.
                    </span>
                  </p>
                </div>

                <label className="tilt-option">
                  <input
                    type="checkbox"
                    checked={allowTilt}
                    onChange={(e) => {
                      clearKeys();
                      setAllowTilt(e.target.checked);
                    }}
                  />
                  Look up and down
                </label>
                {allowTilt && (
                  <div
                    className="direction-pair vertical-keys"
                    role="group"
                    aria-label="Vertical look controls"
                  >
                    {steerButton(["↑", "look_up", "Look up"])}
                    {steerButton(["↓", "look_down", "Look down"])}
                  </div>
                )}
                <p className="tilt-help">
                  {allowTilt
                    ? "If the sky turns black, look down or restart."
                    : "Left and right always turn the camera."}
                </p>
                <div className="world-limit">
                  {snap.progress ? (
                    <>
                      <div className="progress-count">
                        <label htmlFor="world-progress">World frames</label>
                        <span>
                          {snap.progress.generated.toLocaleString("en-US")} /{" "}
                          {snap.progress.limit.toLocaleString("en-US")}
                        </span>
                      </div>
                      <progress
                        id="world-progress"
                        max={snap.progress.limit}
                        value={snap.progress.generated}
                      />
                      <p role="status">
                        {snap.progress.generated >= snap.progress.limit * 0.85
                          ? "This world is nearly complete. Restart to play from the beginning."
                          : "Generation continues while you stand still."}
                      </p>
                    </>
                  ) : (
                    <p>
                      Each world lasts up to 1,437 frames, even when you stand
                      still.
                    </p>
                  )}
                </div>
              </>
            ) : snap.phase === "closing" ? (
              <h2 id="setup-title" role="status">
                Closing your session
              </h2>
            ) : (
              <>
                <h2 id="setup-title">Starting image</h2>
                <div
                  className="scene-list"
                  role="group"
                  aria-labelledby="setup-title"
                >
                  {(custom ? [...scenes, custom] : scenes).map((s) => (
                    <button
                      className="scene"
                      key={s.scene ?? "personal"}
                      type="button"
                      disabled={!editable}
                      aria-pressed={scene === s}
                      onClick={() => {
                        setScene(s);
                        setFileError("");
                      }}
                    >
                      <img src={s.thumbnail ?? s.image} alt="" />
                      <span>{s.name}</span>
                      <i />
                    </button>
                  ))}
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  className="visually-hidden"
                  accept="image/jpeg,image/png,image/webp"
                  tabIndex={-1}
                  aria-label="Upload starting image"
                  onChange={(e) => void choose(e.target.files?.[0])}
                />
                <button
                  className={
                    "upload " + (custom && scene === custom ? "selected" : "")
                  }
                  type="button"
                  disabled={!editable}
                  onClick={() => fileInput.current?.click()}
                >
                  <Icon name="upload" />
                  <b>
                    {loadingImage
                      ? "Preparing image…"
                      : custom
                        ? "Choose another image"
                        : "Choose your own image"}
                  </b>
                </button>
                <p
                  className={"file-note " + (fileError ? "error" : "")}
                  role="status"
                >
                  {fileError ||
                    (scene.encoded
                      ? "Your 640 × 352 crop goes to the runner when you enter."
                      : "JPG, PNG or WebP · Up to 12 MB")}
                </p>
                <dl className="session-spec">
                  <div>
                    <dt>Runner</dt>
                    <dd>1 × H100</dd>
                  </div>
                  <div>
                    <dt>Session capacity</dt>
                    <dd>1 visitor</dd>
                  </div>
                </dl>
              </>
            )}
            <div className="action-area">
              {finished && (
                <div className={"visit-result " + snap.phase} role="status">
                  <p>{snap.message}</p>
                  {snap.supportCode && (
                    <small>
                      Support code <code>{snap.supportCode}</code>
                    </small>
                  )}
                </div>
              )}
              {config?.requiresInvite ? (
                <form onSubmit={login} className="login">
                  <label htmlFor="invite">Invite code</label>
                  <input
                    id="invite"
                    type="password"
                    value={invite}
                    autoComplete="off"
                    onChange={(e) => setInvite(e.target.value)}
                    required
                  />
                  <button className="enter" disabled={checkingInvite}>
                    {checkingInvite ? "Checking…" : "Unlock session"}
                  </button>
                </form>
              ) : (
                <button
                  className={"enter " + (active ? "exit" : "")}
                  id="enter"
                  type="button"
                  disabled={
                    active ? snap.phase === "closing" : busy || !config?.enabled
                  }
                  onClick={() => {
                    if (active) {
                      clearKeys();
                      void world.close(
                        "ended",
                        snap.hasPlayed
                          ? "You left the world."
                          : "Entry cancelled.",
                      );
                    } else if (config) {
                      setAllowTilt(false);
                      setElapsed(0);
                      void world.enter(config.appId, scene, options);
                      if (matchMedia("(max-width: 690px)").matches) {
                        requestAnimationFrame(() =>
                          stage.current
                            ?.closest(".workspace")
                            ?.scrollIntoView({ block: "start" }),
                        );
                      }
                    }
                  }}
                >
                  <span>
                    {active
                      ? snap.phase === "closing"
                        ? "Releasing…"
                        : snap.hasPlayed
                          ? "Leave world"
                          : "Cancel entry"
                      : "Enter world"}
                  </span>
                  <Icon name={active ? "close" : "enter"} />
                </button>
              )}
              {!active && (!finished || authNote) && (
                <p className="session-note" role="status">
                  {authNote || sessionMessage}
                </p>
              )}
            </div>
          </section>
        </div>
        <section className="measurements" aria-labelledby="metrics-title">
          <div className="section-head">
            <h2 id="metrics-title">Session metrics</h2>
            <span>{metricState}</span>
          </div>
          <div className="measure-grid">
            {[
              [
                "First displayed frame",
                metricValue(snap.first, "time"),
                "From Enter to the first frame on screen",
              ],
              [
                "Displayed frame rate",
                metricValue(snap.fps, "rate"),
                "Rolling two-second window",
              ],
              [
                "Estimated GPU cost",
                estimatedGpuUsd === null
                  ? "—"
                  : "$" + estimatedGpuUsd.toFixed(4),
                snap.gpuReadyAt === null && finished
                  ? "Ended before GPU readiness"
                  : "From GPU ready to exit · $4.50/hour",
              ],
              [
                "Longest frame gap",
                metricValue(snap.gap, "time"),
                "While this tab is visible",
              ],
              [
                "Input to display",
                metricValue(snap.latency, "time"),
                snap.latency !== null
                  ? "From input to its first frame on screen"
                  : (snap.settings?.debug ?? debug)
                    ? "Waiting for a marked input"
                    : "Enable “Measure input delay” before entry",
              ],
            ].map(([label, value, note]) => (
              <div key={label}>
                <h3>{label}</h3>
                <output aria-label={label}>{value}</output>
                <small>{note}</small>
              </div>
            ))}
          </div>
          {config?.enabled && !config.requiresInvite && (
            <RecentUsage key={snap.start} visitEnd={billingWindowEnd} />
          )}
          <CostBreakdown />
        </section>
        <details className="diagnostics">
          <summary>
            <span className="terminal-icon" aria-hidden="true">
              ›_
            </span>
            Diagnostics
            <span className="summary-caption">Session trace and network</span>
            <span className="toggle" />
          </summary>
          <div className="diag-content">
            <div className="options">
              <label>
                <input
                  type="checkbox"
                  checked={debug}
                  disabled={active}
                  onChange={(e) => setDebug(e.target.checked)}
                />
                <span>
                  Measure input delay
                  <small>
                    Adds a small ID to the video so the browser can time your
                    keypress to the frame that used it.
                  </small>
                </span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={relay}
                  disabled={active}
                  onChange={(e) => setRelay(e.target.checked)}
                />
                <span>
                  Force TURN relay
                  <small>
                    Test the relay path. Auto mode can use a relay when direct
                    connections fail.
                  </small>
                </span>
              </label>
              <label>
                <span>
                  Image conditioning
                  <small id="conditioning-help">
                    {!active
                      ? "Choose how the model prepares your image before entering."
                      : snap.phase === "closing"
                        ? "You can change modes when the session closes."
                        : snap.hasPlayed
                          ? "Set at entry. Choose Leave world to change modes."
                          : "Set at entry. Choose Cancel entry to change modes."}
                  </small>
                </span>
                <select
                  aria-label="Conditioning"
                  aria-describedby="conditioning-help"
                  value={mode}
                  disabled={active}
                  onChange={(e) => setMode(e.target.value as Mode)}
                >
                  <option value="default">Deployment default</option>
                  <option value="eager">Eager reference</option>
                  <option value="progressive">Progressive experiment</option>
                  <option value="prefill">Prepare before play</option>
                </select>
              </label>
            </div>
            <p className="diag-help">
              Choose diagnostic settings before entering.
            </p>
            <div className="network-row">
              <span>
                Network route <b>{snap.route}</b>
              </span>
              <button
                className="text-button"
                disabled={!canMove || snap.inspecting}
                onClick={() => void world.inspect()}
              >
                {snap.inspecting ? "Checking…" : "Check route"}
              </button>
              <button
                className="text-button"
                disabled={!snap.trace.length}
                onClick={exportTrace}
              >
                Export trace
              </button>
            </div>
            {snap.previousVisit && (
              <p className="previous-visit">
                <b>Previous visit</b> {snap.previousVisit}
              </p>
            )}
            <ol className="trace" aria-label="Session timeline">
              {snap.trace.length ? (
                snap.trace.map((row, i) => (
                  <li key={i}>
                    <time>{(row.ms / 1000).toFixed(2)} s</time>
                    <b>{row.event}</b>
                    {row.detail && <span>{row.detail}</span>}
                  </li>
                ))
              ) : (
                <li className="empty">Session events appear when you enter.</li>
              )}
            </ol>
          </div>
        </details>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
