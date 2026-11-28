import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";
import CapacitySimulation from "../../../components/CapacitySimulation";
import pairs from "../../../public/benchmarks/release-pairs.json";
import costs from "../../../public/benchmarks/cohort-cost.json";
import recovery from "../../../public/benchmarks/cold-recovery.json";
import "./reading.css";

type Topic = { title: string; file?: string; slide: string };
const topics: Record<string, Topic> = {
  market: {
    title: "Where fal competes",
    file: "briefs/market-position.md",
    slide: "market",
  },
  evidence: {
    title: "Test methods and results",
    file: "evidence.md",
    slide: "appendix",
  },
  implementation: {
    title: "Implementation backlog",
    file: "agents.md",
    slide: "appendix",
  },
  notes: {
    title: "Speaker notes",
    file: "speaker-notes.md",
    slide: "appendix",
  },
  "cold-starts": { title: "Cold starts and recovery", slide: "readiness" },
  "session-trace": {
    title: "Trace a player’s session",
    file: "briefs/session-trace.md",
    slide: "readiness",
  },
  "warm-starts": { title: "Ten matched warm starts", slide: "browser-trial" },
  "model-benchmark": {
    title: "Test the inference adapter",
    file: "briefs/model-benchmark.md",
    slide: "browser-trial",
  },
  "serving-cost": {
    title: "What keeping a GPU warm costs",
    file: "briefs/cohort-cost.md",
    slide: "economics",
  },
  "release-checks": {
    title: "Fix the browser quick start",
    file: "briefs/release-checks.md",
    slide: "follow-ups",
  },
  "scene-quality": {
    title: "Moonlit lake with the camera still",
    slide: "follow-ups",
  },
  "partner-launch": {
    title: "Distribution and startup credits",
    file: "briefs/partner-launch.md",
    slide: "follow-ups",
  },
  "replay-to-training": {
    title: "Test a policy on fal Compute",
    file: "briefs/replay-to-training.md",
    slide: "follow-ups",
  },
};

// Render only the Markdown checked into this repository. Resolve its links from
// the original file so the same source works for agents and human readers.
async function renderDocument(file: string) {
  const source = await readFile(
    path.join(process.cwd(), "public", file),
    "utf8",
  );
  return marked.parse(source.replace(/^# .*\n/, ""), {
    async: false,
    walkTokens(token) {
      if (token.type !== "link" || !token.href.startsWith(".")) return;
      const target = path.posix.normalize(
        path.posix.join(path.posix.dirname(file), token.href),
      );
      const doc = Object.entries(topics).find(
        ([, value]) => value.file === target,
      );
      token.href = doc ? `/appendix/${doc[0]}/` : `/${target}`;
      if (/\.json$/.test(target))
        token.tokens?.push({ type: "text", raw: " (JSON)", text: " (JSON)" });
      if (/\.jpg$/.test(target))
        token.tokens?.push({ type: "text", raw: " (image)", text: " (image)" });
    },
  });
}

function WarmRuns() {
  return (
    <>
      <p>
        I tested ten images twice on the same warm H100. Each pair used the same
        image and noise seed. I alternated which adapter ran first and timed the
        first generated frame in Chrome.
      </p>
      <div className="scroll-table">
        <table>
          <caption>Seconds from Enter to the first displayed frame</caption>
          <thead>
            <tr>
              <th>Image</th>
              <th>Original</th>
              <th>Prefill</th>
              <th>Seconds saved</th>
            </tr>
          </thead>
          <tbody>
            {pairs.runs
              .filter((r) => r.arm === "reference")
              .map((r) => {
                const other = pairs.runs.find(
                  (v) => v.pair === r.pair && v.arm === "candidate",
                )!;
                return (
                  <tr key={r.pair}>
                    <th>{r.pair + 1}</th>
                    <td>{(r.firstFrameMs / 1000).toFixed(2)}</td>
                    <td>{(other.firstFrameMs / 1000).toFixed(2)}</td>
                    <td>
                      {((r.firstFrameMs - other.firstFrameMs) / 1000).toFixed(
                        2,
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      <p>
        All 20 visits displayed a frame that used a player control. Median
        steering latency was 1.10 s on the original adapter and 1.09 s with
        prefill. The change shortened entry. It left a separate latency problem
        during play.
      </p>
      <p>
        <a href="/appendix/model-benchmark/">Inference release checks</a> ·{" "}
        <a href="/benchmarks/release-pairs.json" download>
          Download the paired runs (JSON)
        </a>
      </p>
    </>
  );
}

function ColdRuns() {
  return (
    <>
      <p>
        Two fresh stock runners took 5m 07s and 11m 47s to finish setup. On the
        slower boot, the proxy timed out after 5m 03s while the runner kept
        loading. The request and runner clocks start at different events.
      </p>
      <h2>What happened on retry</h2>
      <p>
        I started from zero allocated GPUs, cancelled during preparation and
        tried again. The browser displayed a generated frame{" "}
        {(recovery.returnFirstMs / 1000).toFixed(2)} seconds after re-entry. The
        first marked turn appeared{" "}
        {(recovery.inputToDisplayMs / 1000).toFixed(2)} seconds after input.
        That run also survived a world restart.
      </p>
      <p>
        The readiness poll recovered a visit. A larger trial on matched cold
        traffic would tell fal whether it helps more players reach their first
        turn.
      </p>
      <p>
        <a href="/appendix/session-trace/">Session trace and release checks</a>{" "}
        ·{" "}
        <a href="/benchmarks/cold-recovery.json" download>
          Download recovery data (JSON)
        </a>
      </p>
    </>
  );
}

function SceneReplay() {
  return (
    <>
      <p>
        The cabin breaks apart while the camera stays still. These frames came
        straight from the model, before WebRTC encoding.
      </p>
      <figure>
        <img
          src="/benchmarks/moonlit-neutral-rgb.jpg"
          alt="Moonlit lake at successive frames with no control input. The cabin’s edges disintegrate as generation continues."
        />
        <figcaption>Fixed seed and camera · Moonlit lake</figcaption>
      </figure>
      <p>
        The original and optimized adapters returned identical RGB values across
        357 frames. The first 141 also matched the upstream loop. That locates
        this scene’s distortion in generation. Network stalls need a separate
        test.
      </p>
      <p>
        <a href="/appendix/evidence/">All measurements</a> ·{" "}
        <a href="/benchmarks/moonlit-controls.json" download>
          Download replay data (JSON)
        </a>
      </p>
    </>
  );
}

function CostStudy() {
  const cost = Object.values(costs.items)
    .flat()
    .reduce((sum, item) => sum + item.cost_total, 0);
  return (
    <>
      <h2>Measured usage</h2>
      <p>
        The {costs.activated} warm visits used ${cost.toFixed(4)} in GPU and CPU
        time for {(costs.playableSeconds / 60).toFixed(2)} minutes of playback.
        That comes to{" "}
        <strong>
          ${(cost / (costs.playableSeconds / 60)).toFixed(3)} per playable
          minute
        </strong>{" "}
        in this test window.
      </p>
      <p>
        <a href="/benchmarks/cohort-cost.json" download>
          Download metered usage (JSON)
        </a>
      </p>
      <CapacitySimulation />
      <h2>Proposed Serverless Usage view</h2>
    </>
  );
}

export function generateStaticParams() {
  return Object.keys(topics).map((topic) => ({ topic }));
}
type PageProps = { params: Promise<{ topic: string }> };
export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { topic } = await params;
  return {
    title: `${topics[topic]?.title ?? "Appendix"} | fal Serverless × WMA`,
  };
}
export default async function ReadingPage({ params }: PageProps) {
  const { topic } = await params,
    entry = topics[topic];
  if (!entry) notFound();
  const html = entry.file ? await renderDocument(entry.file) : null;
  return (
    <>
      <header className="reading-header">
        <a href="/" aria-label="Presentation cover">
          <img src="/assets/fal.svg" width="47" alt="fal" />
        </a>
        <nav>
          <a href="/#appendix">Appendix</a>
          {entry.slide !== "appendix" && (
            <a href={`/#${entry.slide}`}>Back to slide</a>
          )}
        </nav>
      </header>
      <main className="reading">
        <h1>{entry.title}</h1>
        {topic === "warm-starts" && <WarmRuns />}
        {topic === "cold-starts" && <ColdRuns />}
        {topic === "scene-quality" && <SceneReplay />}
        {topic === "serving-cost" && <CostStudy />}
        {html && <div dangerouslySetInnerHTML={{ __html: html }} />}
        <footer>
          <a href="/#appendix">Back to the appendix</a>
        </footer>
      </main>
    </>
  );
}
