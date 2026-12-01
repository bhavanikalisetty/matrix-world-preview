import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";
import "../appendix/[topic]/reading.css";
import "./rl.css";

export const metadata: Metadata = {
  title: "Running an RL loop with fal credits | fal Serverless × WMA",
  description:
    "Field notes from spending ~$80 in fal credits on a live-browser RL pipeline, and six changes that would keep RL training on fal.",
};

async function renderRlNotes() {
  const source = await readFile(
    path.join(process.cwd(), "public", "rl.md"),
    "utf8",
  );
  return marked.parse(source.replace(/^# .*\n/, ""), { async: false });
}

export default async function RlFieldNotesPage() {
  const html = await renderRlNotes();
  return (
    <>
      <header className="reading-header">
        <a href="/" aria-label="Presentation cover">
          <img src="/assets/fal.svg" width="47" alt="fal" />
        </a>
        <nav>
          <a href="/">Deck</a>
          <a href="/appendix/">Appendix</a>
          <a href="/appendix/replay-to-training/">Compute pilot</a>
          <a href="/rl.md">Markdown</a>
        </nav>
      </header>
      <main className="reading">
        <h1>Running an RL loop with fal credits</h1>
        <p className="rl-meta">
          <span>Follow-up field report · Bhavani Kalisetty</span>
          <span>Live-browser post-training &amp; 6-model evals</span>
        </p>
        <section className="rl-summary" aria-label="Key measured figures">
          <div className="rl-card">
            <p className="rl-kicker">Logged on fal OpenRouter</p>
            <strong className="rl-num">$71.07</strong>
            <p className="rl-note">
              249 teacher episodes + 6-model evals (~$9 in early probes; ~$1.45 left).
            </p>
          </div>
          <div className="rl-card accent">
            <p className="rl-kicker">GPU training that left fal</p>
            <strong className="rl-num">~$16</strong>
            <p className="rl-note">
              SFT, two on-policy RL runs, and 24-task vLLM evals ran on Modal H100/B200.
            </p>
          </div>
          <div className="rl-card">
            <p className="rl-kicker">Router caching penalty</p>
            <strong className="rl-num">48%</strong>
            <p className="rl-note">
              Claude cost $0.259/step on fal OpenRouter (8-step L1) vs $0.134/step native cached (21-step L2–L4).
            </p>
          </div>
        </section>
        <div dangerouslySetInnerHTML={{ __html: html }} />
        <footer className="rl-footer">
          <span>
            Related:{" "}
            <a href="/appendix/replay-to-training/">Original Compute pilot brief</a>{" "}
            · <a href="/appendix/cold-starts/">Cold-start tests</a> ·{" "}
            <a href="/appendix/serving-cost/">Serving cost brief</a>
          </span>
          <a href="/rl.md">Download raw Markdown (rl.md)</a>
        </footer>
      </main>
    </>
  );
}
