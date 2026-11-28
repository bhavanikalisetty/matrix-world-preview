import { useState } from "react";

export const chapters = [
  { id: "first-frame", title: "The first playable frame" },
  { id: "cold-start", title: "The proxy timed out during setup" },
  { id: "setup-profile", title: "Where did setup time go?" },
  { id: "playback", title: "SDK live came before playback" },
  { id: "readiness", title: "Trace a playable session" },
  { id: "cost", title: "Price the next visitor" },
  { id: "memory", title: "Reuse the stable encoder state" },
  { id: "browser-trial", title: "The first frame in 6.9 seconds" },
  { id: "docs", title: "Test the path in the docs" },
  { id: "handoff", title: "Engineering briefs" },
] as const;

function Heading({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="heading">
      <h1>{title}</h1>
      {children && <p className="lead">{children}</p>}
    </div>
  );
}

export function Cover() {
  return (
    <div className="cover-layout">
      <div className="cover-copy">
        <p className="section-name">
          fal Serverless and World Model Accelerator
        </p>
        <h1>
          <span>The first </span>
          <span>
            playable <em>frame</em>
          </span>
        </h1>
        <p className="cover-summary">
          My first connection timed out. A warm runner showed me the world in
          three seconds.
        </p>
        <p className="byline">Bhavani Kalisetty</p>
      </div>
      <figure
        className="ticket-stage"
        aria-label="Warm relay test. The SDK reported live at 2.170 seconds. The browser displayed video at 3.017 seconds."
      >
        <div className="registration-marks" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="ticket">
          <div className="ticket-header">
            <span>Warm H100</span>
            <span>27 Nov 2026</span>
          </div>
          <div className="ticket-body">
            <div className="ticket-model">
              <span className="ink-dot" />
              Matrix-Game 2.0
            </div>
            <div className="time-display">
              3.017<span> s</span>
            </div>
            <div className="ticket-caption">
              First displayed frame · bundled scene
            </div>
          </div>
          <div className="ticket-stub">
            <span>SDK live 2.170s</span>
            <span>TURN relay</span>
          </div>
        </div>
      </figure>
    </div>
  );
}

export function ColdStart() {
  return (
    <>
      <Heading title="The proxy timed out during setup" />
      <div className="chart-panel cold-chart">
        <div className="chart-header">
          <span>Setup and proxy wait</span>
          <span>Two stock H100 boots</span>
        </div>
        <div className="axis">
          <span>0</span>
          <span>3 min</span>
          <span>6 min</span>
          <span>9 min</span>
          <span>12 min</span>
        </div>
        <div className="time-row">
          <span>Boot 1</span>
          <div className="bar-track">
            <div className="bar first" />
          </div>
          <b>5m 07s</b>
        </div>
        <div className="time-row">
          <span>Boot 2</span>
          <div className="bar-track">
            <div className="bar second" />
          </div>
          <b>11m 47s</b>
        </div>
        <div className="time-row">
          <span>Proxy</span>
          <div className="bar-track">
            <div className="bar proxy" />
          </div>
          <b>5m 03s</b>
        </div>
      </div>
      <p className="finding">
        The local Node proxy exited while waiting for upstream headers. A fresh
        connection played video after the runner finished setup.
      </p>
      <p className="source-note">
        The first two bars measure setup on the runner. The proxy bar measures
        elapsed time from Connect during boot 2. Each timer starts on its own
        clock.
      </p>
    </>
  );
}

const setupPhases = [
  { name: "Resolve artifacts", seconds: 3.63 },
  { name: "Imports and configuration", seconds: 43.58 },
  { name: "Generator and decoder", seconds: 40.77 },
  { name: "Image encoder and CLIP", seconds: 50.73 },
  { name: "Warm-up", seconds: 22.89 },
];

export function SetupProfile() {
  return (
    <>
      <Heading title="Where did setup time go?" />
      <figure className="spans-figure">
        <figcaption>Sequential application spans on one runner</figcaption>
        <ul>
          {setupPhases.map((phase) => (
            <li key={phase.name}>
              <span>{phase.name}</span>
              <div className="span-track" aria-hidden="true">
                <i style={{ width: (phase.seconds / 55) * 100 + "%" }} />
              </div>
              <b>{phase.seconds.toFixed(2)} s</b>
            </li>
          ))}
        </ul>
      </figure>
      <p className="source-note">
        Revision 893e8ff0 · H100 80 GB. These spans exclude queue and platform
        bootstrap. The instrumented deployment used a different revision from
        the two stock boots.
      </p>
    </>
  );
}

export function Playback() {
  return (
    <>
      <Heading title="SDK live came before playback" />
      <div className="playback-grid">
        <div className="playback-big">
          <div className="measurement">
            847<span> ms</span>
          </div>
          <p>
            Between SDK live and first display
            <br />
            on the relay-only connection.
          </p>
        </div>
        <table className="results-table">
          <caption>Two warm opens · same browser</caption>
          <thead>
            <tr>
              <th scope="col">ICE policy</th>
              <th scope="col">SDK live</th>
              <th scope="col">First frame</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Relay only</th>
              <td>2.170 s</td>
              <td>3.017 s</td>
            </tr>
            <tr>
              <th scope="row">Default</th>
              <td>2.928 s</td>
              <td>3.375 s</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="inline-note">
        <b>Inside the session</b>
        <p>
          In one 20.4-second default-ICE run, the browser displayed 15.0 FPS.
          The longest gap between frames reached 425 ms.
        </p>
      </div>
    </>
  );
}

export function Readiness() {
  return (
    <>
      <Heading title="Trace a playable session">
        One Moonlit visit returned HTTP 200 after 88 seconds. Give support one
        code to find the browser’s exit reason and the runner log.
      </Heading>
      <ol className="trace-chain">
        <li>
          <small>Browser</small>
          <strong>Enter</strong>
          <span>Start the visitor’s clock.</span>
        </li>
        <li>
          <small>Serverless</small>
          <strong>Prepare</strong>
          <span>Show capacity and model setup.</span>
        </li>
        <li>
          <small>WMA</small>
          <strong>Connect</strong>
          <span>Keep partial ICE diagnostics.</span>
        </li>
        <li>
          <small>Browser</small>
          <strong>Play</strong>
          <span>Record the first frame and the exit reason.</span>
        </li>
      </ol>
      <div className="inline-note">
        <b>Activation</b>
        <p>
          Of 100 visitors who try to enter, how many see their chosen world and
          complete one verified turn? Count each intended visit once, including retries.
        </p>
      </div>
    </>
  );
}

const rate = 0.00125;
const setup = 306.88;
const gapOptions = [
  { value: 30, label: "30 seconds" },
  { value: 180, label: "3 minutes" },
  { value: 420, label: "7 minutes" },
];

export function Economics() {
  const [gap, setGap] = useState(180);
  const cost = (tail: number) =>
    (Math.min(gap, tail) + (gap > tail ? setup : 0)) * rate;
  const saving = cost(60) - cost(300);
  return (
    <>
      <Heading title="Price the next visitor" />
      <div className="cost-layout">
        <div className="calculator">
          <fieldset>
            <legend>Time between visitors</legend>
            <div className="gap-options">
              {gapOptions.map((x) => (
                <label key={x.value}>
                  <input
                    name="gap"
                    type="radio"
                    value={x.value}
                    checked={gap === x.value}
                    onChange={() => setGap(x.value)}
                  />
                  <span>{x.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <table className="cost-table">
            <caption>Illustrated GPU charge between sessions</caption>
            <thead>
              <tr>
                <th>Idle tail</th>
                <th>Next entry</th>
                <th>GPU cost</th>
              </tr>
            </thead>
            <tbody>
              {[60, 300].map((tail) => (
                <tr key={tail}>
                  <th>{tail}s</th>
                  <td>{gap > tail ? "Cold" : "Warm"}</td>
                  <td>${cost(tail).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="cost-result" role="status" aria-live="polite">
          <strong>
            {saving === 0 ? "Same cost" : "$" + Math.abs(saving).toFixed(2)}
          </strong>
          <p>
            {saving === 0
              ? "Both policies keep the runner warm."
              : saving > 0
                ? "less with a five-minute idle tail. The next visitor can enter a warm world."
                : "more with a five-minute idle tail. Both policies need a fresh boot."}
          </p>
        </div>
      </div>
      <p className="source-note">
        Illustration at $0.00125 per H100-second, with 306.88s of billed setup
        per new boot. Excludes active play and termination. Give owners this
        replay with their actual arrivals and metered cost.
      </p>
    </>
  );
}

export function Memory() {
  return (
    <>
      <Heading title="Reuse the stable encoder state" />
      <div className="conditioning-grid">
        <div className="seed-stat">
          <span>Full eager VAE encode</span>
          <strong>
            10.8<span> s</span>
          </strong>
        </div>
        <div className="seed-stat target">
          <span>Full optimized VAE encode</span>
          <strong>
            0.922<span> s</span>
          </strong>
        </div>
      </div>
      <p className="finding">
        All three scenes matched the full reference, 20,275,200 latent values
        per scene. Peak allocated memory fell from 14,928 to 9,597 MiB. The
        reserved CUDA pool held at 16,872 MiB.
      </p>
      <p className="source-note">
        On all three seeds, the zero-input encoder state stopped changing at
        latent 32. Prefill reuses that verified state before play. Timings cover
        the VAE on one H100, BF16, 640 × 352 images.
      </p>
    </>
  );
}

export function BrowserTrial() {
  return (
    <>
      <Heading title="The first frame in 6.9 seconds" />
      <table className="trial-table">
        <caption>Median across ten warm H100 photo starts per mode</caption>
        <thead>
          <tr>
            <th scope="col">Visitor measurement</th>
            <th scope="col">Eager</th>
            <th scope="col">Prefill</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Enter to first marked frame</th>
            <td>16.703 s</td>
            <td>6.889 s</td>
          </tr>
          <tr>
            <th scope="row">Keypress to sampled input on screen</th>
            <td>1,096.5 ms</td>
            <td>1,086.2 ms</td>
          </tr>
          <tr>
            <th scope="row">Displayed frames per second</th>
            <td>16.44</td>
            <td>16.54</td>
          </tr>
        </tbody>
      </table>
      <p className="finding">
        All 20 visits reached the correct marked world. Prefill cut median entry
        time by 58.8%. Median input response and displayed FPS held close to the
        eager reference.
      </p>
    </>
  );
}

export function Docs() {
  return (
    <>
      <Heading title="Test the path in the docs" />
      <dl className="docs-rows">
        <div>
          <dt>Document key scopes</dt>
          <dd>
            A submit-only key created a job, then status and result returned
            404. Server-side submit, read and cancel scopes completed the queue
            flow.
          </dd>
        </div>
        <div>
          <dt>Keep the proxy alive</dt>
          <dd>
            Publish a tested SDK pair. Exercise a slow upstream, release the
            pending request and verify the next visitor can connect.
          </dd>
        </div>
        <div>
          <dt>Show when billing ends</dt>
          <dd>
            Document the idle countdown after disconnect. Verify the runner
            reaches its terminal state and the allocated GPU count reaches zero.
          </dd>
        </div>
      </dl>
      <p className="source-note">
        Start in “Connect a browser to WMA” and the Matrix-Game cleanup guide.
        Track clean install to first frame and support reports per new
        deployment.
      </p>
    </>
  );
}

const briefs = [
  {
    name: "Playable-session trace",
    team: "WMA SDK + Serverless",
    path: "session-trace.md",
  },
  {
    name: "Cohort cost replay",
    team: "Serverless analytics",
    path: "cohort-cost.md",
  },
  {
    name: "Cold-start smoke tests",
    team: "Developer experience",
    path: "release-checks.md",
  },
  {
    name: "Conditioning and session density",
    team: "Inference engineering",
    path: "model-benchmark.md",
  },
];

export function Handoff() {
  return (
    <>
      <Heading title="Engineering briefs">
        Track activation, input response and the bill for one cohort. Then time
        how long the customer takes to serve a second checkpoint through the
        same browser.
      </Heading>
      <div className="handoff-list">
        {briefs.map((brief) => (
          <a
            href={"/briefs/" + brief.path}
            key={brief.path}
            target="_blank"
            rel="noreferrer"
          >
            <span>{brief.name}</span>
            <small>{brief.team}</small>
            <b>MD</b>
          </a>
        ))}
      </div>
      <div className="support-links">
        <a
          href="https://world-preview-lab.vercel.app"
          target="_blank"
          rel="noreferrer"
        >
          World preview lab
        </a>
        <a href="/speaker-notes.md" target="_blank" rel="noreferrer">
          Speaker notes
        </a>
        <a href="/evidence.md" target="_blank" rel="noreferrer">
          Measurements and sources
        </a>
      </div>
    </>
  );
}
