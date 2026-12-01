import type { Metadata } from "next";
import "./rl.css";

export const metadata: Metadata = {
  title: "Running RL with fal credits | fal Serverless × WMA",
  description:
    "Unit-economics and platform comparison of fal and Modal across a live-browser RL loop: hosted inference, custom checkpoint serving, SFT, and on-policy RL.",
};

export default function RlFieldNotesPage() {
  return (
    <div className="rl-shell">
      <header className="rl-header">
        <div className="rl-header-inner">
          <a href="/" aria-label="Presentation cover">
            <img src="/assets/fal.svg" width="42" alt="fal" />
          </a>
          <nav>
            <a href="/">Deck</a>
            <a href="/appendix/">Appendix</a>
            <a href="/appendix/replay-to-training/">Compute pilot</a>
            <a href="/rl.md">Markdown</a>
          </nav>
        </div>
      </header>

      <main className="rl-main">
        <section className="rl-hero">
          <h1>Running RL with fal credits</h1>
          <p className="rl-intro">
            Follow-up to my{" "}
            <a href="/appendix/replay-to-training/">Matrix-Game Compute brief</a>
            . I ran a full browser-agent post-training loop for{" "}
            <code>Qwen/Qwen3.5-9B</code>: teacher rollouts, SFT, on-policy RL,
            and custom checkpoint evaluation across live headless-Chrome tasks.
          </p>

          <div className="rl-thesis">
            <p className="rl-thesis-kicker">Main takeaway · fal vs Modal</p>
            <p>
              fal OpenRouter works well for hosted open-model rollouts (
              <span className="px">$0.03–$0.26</span>/ep), but{" "}
              <span className="rl-hl">
                Modal beat fal on every custom GPU workload: short SFT and RL
                runs (<span className="px">$0.65–$6.81</span>) and burst vLLM
                checkpoint evals (<span className="px">$0.46</span>)
              </span>
              . Closing three gaps lets fal own the whole RL loop instead of
              handing training and custom serving to Modal.
            </p>
          </div>
        </section>

        <section className="rl-stats" aria-label="Key measured figures">
          <div className="rl-stat">
            <p className="rl-stat-label">Hosted open models (fal)</p>
            <strong className="rl-stat-num">$0.03–$0.26</strong>
            <p className="rl-stat-note">
              Per episode on fal OpenRouter across DeepSeek, GLM, and Qwen-397B.
            </p>
          </div>
          <div className="rl-stat accent">
            <p className="rl-stat-label">24-task vLLM eval (Modal)</p>
            <strong className="rl-stat-num">$0.46</strong>
            <p className="rl-stat-note">
              4-min H100 burst on warm volume, zero idle tail (SFT ~$0.65, RL
              $6.69–$6.81).
            </p>
          </div>
          <div className="rl-stat">
            <p className="rl-stat-label">Router caching penalty</p>
            <strong className="rl-stat-num">48%</strong>
            <p className="rl-stat-note">
              Claude $0.259/step on fal router vs $0.134/step native cached.
            </p>
          </div>
        </section>

        <section className="rl-section">
          <div className="rl-section-head">
            <h2>Cost and fit across the RL loop: fal vs Modal</h2>
            <span className="rl-badge secondary">Comparison</span>
          </div>
          <div className="rl-table-wrap">
            <table className="rl-table">
              <thead>
                <tr>
                  <th>RL workload</th>
                  <th>fal today</th>
                  <th>Modal / native</th>
                  <th>Why it split</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="rl-col-strong">
                    Hosted open-model inference (teacher rollouts &amp;
                    baselines)
                  </td>
                  <td>
                    fal OpenRouter (<span className="px">$0.026–$0.26</span>
                    /ep)
                  </td>
                  <td className="rl-col-muted">Kept on fal</td>
                  <td>
                    One key across Qwen, DeepSeek, and GLM (
                    <span className="px">$59.29</span> spent). Already fast and
                    cheap.
                  </td>
                </tr>
                <tr>
                  <td className="rl-col-strong">
                    Long multi-turn closed-model inference (
                    <span className="px">20+</span> turns)
                  </td>
                  <td>
                    fal OpenRouter (<span className="px">$0.259</span>/step on
                    8-step Claude)
                  </td>
                  <td className="rl-col-strong">
                    Native API (<span className="px">$0.134</span>/step on
                    21-step Claude)
                  </td>
                  <td>
                    <span className="px">48%</span> cheaper per step direct
                    because ephemeral prompt caching passed through.
                  </td>
                </tr>
                <tr className="rl-row-highlight">
                  <td className="rl-col-strong">
                    Custom checkpoint serving for evals (own 9B/27B weights)
                  </td>
                  <td>
                    Serverless (<span className="px">$4.50</span>/hr H100;{" "}
                    <span className="px">5m 07s–11m 47s</span> cold boot,{" "}
                    <span className="px">5m 03s</span> cutoff, idle tail)
                  </td>
                  <td className="rl-col-strong">
                    Modal vLLM job (<span className="px">$0.46–$0.79</span> per
                    24-task eval, ~4 min)
                  </td>
                  <td>
                    Warm persistent weight volume + instant shutdown to{" "}
                    <span className="px">$0</span>. No cold-boot timeout or idle
                    billing tail.
                  </td>
                </tr>
                <tr className="rl-row-highlight">
                  <td className="rl-col-strong">
                    Short SFT &amp; on-policy RL jobs (
                    <span className="px">6–65</span> min, 1× H100/B200)
                  </td>
                  <td>
                    Compute (manual hourly cluster) or stateless Serverless
                  </td>
                  <td className="rl-col-strong">
                    Modal GPU job (<span className="px">~$0.65</span> SFT,{" "}
                    <span className="px">$6.81</span> H100 RL,{" "}
                    <span className="px">$6.69</span> B200 RL)
                  </td>
                  <td>
                    Per-second billing, mounted checkpoint and kernel volumes,
                    auto-teardown on exit or dollar cap.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="rl-section">
          <div className="rl-section-head">
            <h2>Main focus: three gaps that moved GPU jobs to Modal</h2>
            <span className="rl-badge primary">Core blockers</span>
          </div>

          <div className="rl-core-list">
            <article className="rl-core-card">
              <div className="rl-core-top">
                <span className="rl-item-idx">01</span>
                <h3>Per-second GPU jobs between Serverless and Compute</h3>
              </div>
              <p>
                RL post-training and checkpoint evaluation sit between fal’s two
                GPU products. Serverless targets stateless serving, where my
                cold H100 boot took <span className="px">5m 07s–11m 47s</span>{" "}
                and timed out the proxy at <span className="px">5m 03s</span> (
                <a href="/appendix/cold-starts/">cold-start data</a>). Compute
                targets manually provisioned, hourly billed clusters. My loop
                needed bursts of <span className="px">4–70</span> minutes on one
                GPU, then instant shutdown to zero. On Modal, a persistent
                volume kept base weights and Triton kernels warm, bringing a
                full 24-task vLLM eval to <span className="px">$0.46</span>.
              </p>
              <div className="rl-build">
                <span className="rl-build-tag">Build</span>
                Ship a single-command <code>fal jobs run</code> (and Python SDK)
                primitive billed per second, backed by mounted persistent
                volumes and automatic teardown on exit or dollar cap.
              </div>
            </article>

            <article className="rl-core-card">
              <div className="rl-core-top">
                <span className="rl-item-idx">02</span>
                <h3>Co-located rollout and training images</h3>
              </div>
              <p>
                Naive PyTorch <code>model.generate()</code> without cross-turn
                KV-cache reuse took <span className="px">19</span> minutes (
                <span className="px">$1.51</span>) for one 8-path batch and hit
                my <span className="px">$3.00</span> stop-loss before step 1
                finished backward. Moving rollouts onto vLLM with prefix caching
                and sleep/wake weight handoff on one H100 cut each batch to{" "}
                <span className="px">39–68s</span> (over{" "}
                <span className="px">15×</span> faster).
              </p>
              <ul className="rl-item-list">
                <li>
                  <code>causal-conv1d</code> failed silently during image build
                  and fell back to slow reference PyTorch conv1d.
                </li>
                <li>
                  Moving H100 to B200 broke <code>flashinfer</code> looking for{" "}
                  <code>nvcc</code> until I forced{" "}
                  <code>--attention-backend FLASH_ATTN</code>.
                </li>
                <li>
                  Hybrid Mamba/GDN weights (<code>Qwen/Qwen3.8-27B</code>)
                  failed on default <code>max_num_seqs=1024</code> until capped
                  to <code>max(16, batch_size * 4)</code>.
                </li>
              </ul>
              <div className="rl-build">
                <span className="rl-build-tag">Build</span>
                Publish pre-verified RL base images per GPU family (H100, H200,
                B200) with matching CUDA, PyTorch, vLLM, <code>flash-attn</code>
                , and <code>causal-conv1d</code> binaries, plus a sleep/wake
                LoRA sync template.
              </div>
            </article>

            <article className="rl-core-card">
              <div className="rl-core-top">
                <span className="rl-item-idx">03</span>
                <h3>Prompt caching through the OpenRouter gateway</h3>
              </div>
              <p>
                Multi-turn agents resend the same system instructions, tool
                schema, and growing page state on every turn (
                <span className="px">20K–60K</span> tokens by turn{" "}
                <span className="px">15</span>). Through fal’s OpenAI-compatible
                router, Claude cost <span className="px">$0.259</span>/step (
                <span className="px">$6.22</span> across{" "}
                <span className="px">24</span> steps on short runs). On
                Anthropic’s native API with ephemeral cache breakpoints, the
                same model cost <span className="px">$0.134</span>/step (
                <span className="px">$19.77</span> across{" "}
                <span className="px">148</span> steps on 21-step runs). That is{" "}
                <span className="px">48%</span> cheaper per step on episodes
                nearly three times as long.
              </p>
              <div className="rl-build">
                <span className="rl-build-tag">Build</span>
                Forward provider cache controls through{" "}
                <code>fal.run/openrouter/router</code> (or expose native
                Anthropic and Gemini wire formats under <code>FAL_KEY</code>)
                and return <code>cached_tokens</code> next to exact dollar{" "}
                <code>usage.cost</code>.
              </div>
            </article>
          </div>
        </section>

        <section className="rl-section">
          <div className="rl-section-head">
            <h2>Supporting fixes: operational friction across runs</h2>
            <span className="rl-badge secondary">Secondary</span>
          </div>

          <div className="rl-peripheral-list">
            <article className="rl-peripheral">
              <span className="rl-item-idx">04</span>
              <div>
                <h3>Hard spend caps and live balance in the API</h3>
                <p>
                  Running <span className="px">249</span> teacher episodes and
                  multi-model router calls forced me to write a local
                  reservation ledger with worst-case token bounds. One run still
                  burned <span className="px">$12.38</span> before I spotted a{" "}
                  <span className="px">154</span>-char UI truncation bug that a
                  6-episode (<span className="px">$1.50</span>) pilot would have
                  caught. When credits dropped near zero mid-sweep, in-flight
                  runs failed hard instead of draining cleanly.
                </p>
                <div className="rl-build">
                  <span className="rl-build-tag">Build</span>
                  Add <code>X-Fal-Max-Budget-Usd</code>,{" "}
                  <code>GET /v1/account/balance</code>, and a{" "}
                  <code>fal-cost-usd</code> response header tied to the{" "}
                  <a href="/appendix/serving-cost/">serving cost view</a>.
                </div>
              </div>
            </article>

            <article className="rl-peripheral">
              <span className="rl-item-idx">05</span>
              <div>
                <h3>Async timeouts, key scopes, and zero-GPU checks</h3>
                <p>
                  The same three operational bugs appeared in both Matrix-Game
                  WMA and my browser-agent runs: synchronous timeouts (
                  <span className="px">5m 03s</span> proxy cutoff during an{" "}
                  <span className="px">11m 47s</span> boot;{" "}
                  <code>httpx.ReadTimeout</code> on laptop sleep losing{" "}
                  <span className="px">$0.35</span>), submit-only keys returning{" "}
                  <span className="px">404</span> on status/result (
                  <a href="/appendix/release-checks/">release checks</a>), and
                  no instant zero-GPU check after closing a session.
                </p>
                <div className="rl-build">
                  <span className="rl-build-tag">Build</span>
                  Default long boots and rollouts to async polling with resume,
                  ship a <code>submit + read + cancel</code> key preset, and add
                  one low-latency zero-GPU check across <code>fal apps</code>{" "}
                  and <code>fal jobs</code>.
                </div>
              </div>
            </article>

            <article className="rl-peripheral">
              <span className="rl-item-idx">06</span>
              <div>
                <h3>Co-located CPU workers, forkable state, and eval gates</h3>
                <p>
                  Both Matrix-Game (video world model) and my RL harness (ten
                  live Chrome apps) need the same contract underneath:{" "}
                  <code>reset(seed)</code>, <code>step(action)</code>, fast
                  fork, and an independent verifier. During RL, a 6-vertical dev
                  sentinel caught an over-aggressive step (
                  <code>lr=1.2e-5</code>, <span className="px">~23%</span>{" "}
                  weight shift, <code>pass@4</code> down{" "}
                  <span className="px">83% → 17%</span>) and rolled it back.
                  Strictly on-policy updates (<code>lr=2e-6</code>,{" "}
                  <span className="px">2.44%</span> shift across{" "}
                  <span className="px">248</span> layers) produced the winning
                  checkpoint.
                </p>
                <div className="rl-build">
                  <span className="rl-build-tag">Build</span>
                  Co-locate lightweight CPU environment workers (Playwright,
                  robotics sims, or WMA) beside GPU rollout servers with fork
                  support and an eval gate before promoting weights to
                  Serverless.
                </div>
              </div>
            </article>
          </div>
        </section>

        <section className="rl-section">
          <div className="rl-section-head">
            <h2>What I would ship first</h2>
            <span className="rl-badge primary">Sequence</span>
          </div>
          <div className="rl-table-wrap">
            <table className="rl-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Deliverable</th>
                  <th>Owner</th>
                  <th>Acceptance check</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="rl-col-rank">01</td>
                  <td className="rl-col-strong">
                    Ephemeral GPU jobs and warm volumes
                  </td>
                  <td className="rl-col-muted">Compute + Serverless</td>
                  <td>
                    Run a 6-min SFT job and 4-min vLLM checkpoint eval on cached
                    weights. Verify zero GPUs within{" "}
                    <span className="px">30s</span> of exit and billed seconds
                    matching runtime.
                  </td>
                </tr>
                <tr>
                  <td className="rl-col-rank">02</td>
                  <td className="rl-col-strong">Router prompt caching</td>
                  <td className="rl-col-muted">Router / Model APIs</td>
                  <td>
                    Run a 20-step Claude episode through <code>FAL_KEY</code>.
                    Verify per-step cost stays within{" "}
                    <span className="px">10%</span> of the native cached API.
                  </td>
                </tr>
                <tr>
                  <td className="rl-col-rank">03</td>
                  <td className="rl-col-strong">
                    Live budget and balance API
                  </td>
                  <td className="rl-col-muted">Billing + API Platform</td>
                  <td>
                    Run a parallel sweep with a{" "}
                    <span className="px">$5.00</span> cap. Verify in-flight
                    calls settle cleanly and spend stops at the cap plus one
                    bounded turn.
                  </td>
                </tr>
                <tr>
                  <td className="rl-col-rank">04</td>
                  <td className="rl-col-strong">Verified RL base images</td>
                  <td className="rl-col-muted">Applied Inference + DX</td>
                  <td>
                    Boot one H100 and one B200 job from the template. Complete a
                    rollout, LoRA update, and eval gate with zero kernel
                    fallbacks or <code>nvcc</code> errors.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="rl-section">
          <div className="rl-section-head">
            <h2>Supporting evidence: spend ledger and RL outcome</h2>
            <span className="rl-badge secondary">Measured logs</span>
          </div>
          <div className="rl-table-wrap">
            <table className="rl-table">
              <thead>
                <tr>
                  <th>Workload</th>
                  <th>Platform</th>
                  <th className="rl-col-num">Spend</th>
                  <th>Observed outcome</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="rl-col-strong">
                    Teacher rollouts (<span className="px">249</span> eps,{" "}
                    <span className="px">92</span> passes)
                  </td>
                  <td className="rl-col-muted">fal OpenRouter</td>
                  <td className="rl-col-num">$54.86</td>
                  <td>
                    <code>qwen3.8-max</code> ran{" "}
                    <span className="px">$0.12–$0.26</span>/ep after UI fixes;{" "}
                    <code>deepseek-v4.1-flash</code> collected{" "}
                    <span className="px">11</span> passing L2 traces for{" "}
                    <span className="px">$0.50</span>.
                  </td>
                </tr>
                <tr>
                  <td className="rl-col-strong">
                    Open-model baseline inference (
                    <span className="px">60</span> eps, 3 models)
                  </td>
                  <td className="rl-col-muted">fal OpenRouter</td>
                  <td className="rl-col-num">$4.43</td>
                  <td>
                    DeepSeek (<span className="px">$0.71</span>) and GLM (
                    <span className="px">$0.80</span>) ran{" "}
                    <span className="px">$0.026–$0.038</span>/ep across{" "}
                    <span className="px">24</span> tasks; Qwen-397B ran{" "}
                    <span className="px">$2.92</span> across{" "}
                    <span className="px">12</span>.
                  </td>
                </tr>
                <tr>
                  <td className="rl-col-strong">
                    Closed-model baseline inference (
                    <span className="px">12</span> eps, 3 models)
                  </td>
                  <td className="rl-col-muted">fal OpenRouter</td>
                  <td className="rl-col-num">$11.78</td>
                  <td>
                    Claude ran <span className="px">$0.259</span>/step on 8-step
                    runs via router vs <span className="px">$0.134</span>/step
                    on native cached 21-step runs.
                  </td>
                </tr>
                <tr>
                  <td className="rl-col-strong">Early probes and retries</td>
                  <td className="rl-col-muted">fal OpenRouter</td>
                  <td className="rl-col-num">~$9.00</td>
                  <td>
                    Schema, vision, and timeout checks before full sweeps (
                    <span className="px">~$1.45</span> remaining).
                  </td>
                </tr>
                <tr className="rl-row-highlight">
                  <td className="rl-col-strong">
                    Custom GPU jobs: SFT, RL, and vLLM evals
                  </td>
                  <td className="rl-col-muted">Modal H100 / B200</td>
                  <td className="rl-col-num">~$16.00</td>
                  <td>
                    6-min SFT (<span className="px">~$0.65</span>), H100 RL (
                    <span className="px">$6.81</span>), B200 RL (
                    <span className="px">$6.69</span>), 4-min checkpoint evals (
                    <span className="px">$0.46–$0.79</span>).
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="rl-footnote">
            RL result: on <span className="px">24</span> unseen live-Chrome
            tasks across four tiers, <code>Qwen/Qwen3.5-9B</code> rose from{" "}
            <span className="px">0/24</span> strict pass (base) to{" "}
            <span className="px">2/24</span> (SFT) to{" "}
            <span className="px">3/24</span> (<span className="px">100%</span>{" "}
            on Frontier L1, <span className="px">3.4×</span> gated reward, 95%
            CI <span className="px">[+0.005, +0.243]</span>) in round 1. Round
            2 passed a sealed out-of-distribution L2 task, the only Qwen model
            tested (9B, 27B, or 397B) to pass L2 on that split.
          </p>

          <p className="rl-closing">
            The OpenRouter gateway already makes fal an easy place to run hosted
            teacher rollouts and open-model baselines through one key. Closing
            the gap between Serverless and Compute with per-second GPU jobs,
            warm volumes, prompt caching, and hard spend caps is how fal wins
            the training and custom checkpoint-serving spend back from Modal.
          </p>
        </section>

        <footer className="rl-footer">
          <span>
            Related:{" "}
            <a href="/appendix/replay-to-training/">Compute pilot brief</a> ·{" "}
            <a href="/appendix/cold-starts/">Cold-start tests</a> ·{" "}
            <a href="/appendix/serving-cost/">Serving cost brief</a>
          </span>
          <a href="/rl.md">Download raw Markdown (rl.md)</a>
        </footer>
      </main>
    </div>
  );
}
