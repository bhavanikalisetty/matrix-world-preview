import type { ReactNode } from "react";

const demo = "https://world-preview-lab.vercel.app";
const github = "https://github.com/bhavanikalisetty/matrix-world-preview";

function Title({ children }: { children: ReactNode }) {
  return <h2 className="headline">{children}</h2>;
}

function LinkOut({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="source" href={href} target="_blank" rel="noreferrer">
      {children}
      <span aria-hidden="true"> ↗</span>
    </a>
  );
}

function Cover() {
  return (
    <div className="cover">
      <div className="cover-copy">
        <h1>fal Serverless × WMA</h1>
        <p className="cover-dek">Product recommendations</p>
      </div>
      <figure className="world-cover">
        <div className="world-art">
          <img
            src="/assets/pine-heath.jpg"
            alt="A sunlit clearing among pine trees, the starting image for the playable world"
          />
        </div>
        <figcaption>
          <span>Matrix-Game 2.0</span>
          <LinkOut href={demo}>Play the demo</LinkOut>
        </figcaption>
      </figure>
    </div>
  );
}

function Decision() {
  return (
    <>
      <Title>What I’d ship first</Title>
      <p className="lead">
        I started the stock example twice from zero, timed 20 visits on a warm GPU
        and checked the bill.
      </p>
      <ol className="priorities">
        <li>
          <span className="rank">1</span>
          <div>
            <h3>Open WebRTC when the GPU is ready</h3>
            <p>
              Poll for readiness during setup. Let players cancel or
              retry, and give support one code to trace the visit.
            </p>
          </div>
          <span className="owner">WMA SDK</span>
        </li>
        <li>
          <span className="rank">2</span>
          <div>
            <h3>Skip repeated work on the starting image</h3>
            <p>
              Ship the faster Matrix-Game adapter with a test that catches any
              change to its output or steering.
            </p>
          </div>
          <span className="owner">Inference + Examples</span>
        </li>
        <li>
          <span className="rank">3</span>
          <div>
            <h3>Show when a warm GPU pays off</h3>
            <p>
              Use the customer’s own arrivals to compare idle settings, the bill
              and the wait for a first frame.
            </p>
          </div>
          <span className="owner">Serverless Analytics</span>
        </li>
      </ol>
    </>
  );
}

function Proof() {
  return (
    <>
      <Title>The first frame came 10 seconds sooner</Title>
      <p className="lead">
        Matrix-Game encodes a photo and 1,436 blank frames. I reused the encoder
        state once it stopped changing.
      </p>
      <div className="proof">
        <figure className="entry-chart">
          <figcaption>
            Median time from Enter to the first displayed frame
          </figcaption>
          <div className="bar-row">
            <span>Original</span>
            <div className="bar-axis">
              <div className="bar original" style={{ width: "92.8%" }}>
                <b>
                  16.70<span>s</span>
                </b>
              </div>
            </div>
          </div>
          <div className="bar-row">
            <span>Prefill</span>
            <div className="bar-axis">
              <div className="bar prefill" style={{ width: "38.3%" }}>
                <b>
                  6.89<span>s</span>
                </b>
              </div>
            </div>
          </div>
        </figure>
        <aside className="result">
          <strong className="numeral">
            59<span>%</span>
          </strong>
          <p>shorter warm entry</p>
        </aside>
      </div>
      <p className="takeaway">
        <b>Ship prefill in the Matrix-Game example.</b> Verify identical
        conditioning values and measure steering on every release. A turn still
        took 1.09 seconds to reach the screen.
      </p>
      <div className="references">
        <span>10 matched pairs · 1 warm H100 · browser timing</span>
        <LinkOut href="/benchmarks/release-pairs.json">Paired runs</LinkOut>
        <LinkOut href={github}>Code</LinkOut>
      </div>
    </>
  );
}

function Sessions() {
  return (
    <>
      <Title>The proxy timed out before the GPU was ready</Title>
      <p className="lead">
        On a cold start, my proxy waited for fal to answer. It quit while the
        runner was still loading the model.
      </p>
      <div className="diagnosis">
        <div>
          <p className="label">Browser attempt</p>
          <strong className="numeral">5m 03s</strong>
          <h3>The proxy timed out</h3>
        </div>
        <div>
          <p className="label">Runner setup</p>
          <strong className="numeral">11m 47s</strong>
          <h3>The runner finished setup</h3>
        </div>
      </div>
      <p className="takeaway">
        <b>I moved readiness ahead of WebRTC.</b> In a live test I cancelled
        during setup, re-entered and steered. I’d ship this flow in the WMA
        client and link each visit to its runner log.
      </p>
      <div className="references">
        <LinkOut href="/benchmarks/cold-recovery.json">Recovery test</LinkOut>
        <LinkOut href="/briefs/session-trace.md">
          Browser and runner trace
        </LinkOut>
      </div>
    </>
  );
}

function Cost() {
  return (
    <>
      <Title>A warm GPU can cost less</Title>
      <p className="lead">
        In this example, keeping the GPU on saves money if the next player
        arrives in three minutes. At seven minutes, shutting it down sooner
        costs less.
      </p>
      <div className="cost-layout">
        <div className="unit-cost">
          <p className="label">Measured · 20 visits</p>
          <strong className="numeral">$0.154</strong>
          <h3>per playable minute</h3>
          <p>
            $0.6144 in GPU and CPU charges for 3.99 minutes of browser playback.
          </p>
        </div>
        <div className="policy">
          <p className="label">Modeled · time between players</p>
          <table>
            <caption>Cost between visits</caption>
            <thead>
              <tr>
                <th>Next arrival</th>
                <th>
                  Stay warm
                  <br />1 min
                </th>
                <th>
                  Stay warm
                  <br />5 min
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>After 3 min</th>
                <td>$0.46</td>
                <td className="better">$0.23</td>
              </tr>
              <tr>
                <th>After 7 min</th>
                <td className="better">$0.46</td>
                <td>$0.76</td>
              </tr>
            </tbody>
          </table>
          <p>One H100 at $4.50/hr. Assumes a 307-second cold setup.</p>
        </div>
      </div>
      <p className="takeaway">
        I’d add this comparison to <b>Serverless Usage</b>. Replay the
        customer’s arrivals and show what each idle setting costs and how many
        players wait too long.
      </p>
      <div className="references">
        <LinkOut href="/benchmarks/cohort-cost.json">Metered charges</LinkOut>
        <LinkOut href="/briefs/cohort-cost.md">Cost assumptions</LinkOut>
      </div>
    </>
  );
}

function FollowOns() {
  return (
    <>
      <Title>What else I’d change</Title>
      <div className="follow-ons">
        <div>
          <h3>Fix the setup guide</h3>
          <p>
            Publish the SDK versions we tested, the three queue permissions and
            how to confirm the GPU shut down.
          </p>
          <LinkOut href="/briefs/release-checks.md">Docs fixes</LinkOut>
        </div>
        <div>
          <h3>Replay scenes that break</h3>
          <div className="replay-example">
            <figure>
              <img
                src="/assets/moonlit-9.jpg"
                alt="Cabin beside Moonlit lake before the picture breaks up"
              />
              <figcaption>
                Frame <b>9</b>
              </figcaption>
            </figure>
            <figure>
              <img
                src="/assets/moonlit-165.jpg"
                alt="The same cabin dissolving with no player input"
              />
              <figcaption>
                Frame <b>165</b>
              </figcaption>
            </figure>
          </div>
          <LinkOut href="/benchmarks/moonlit-neutral-rgb.jpg">
            Stationary camera, raw model output
          </LinkOut>
        </div>
        <div>
          <h3>Help partners find customers</h3>
          <p>
            Give studios a playable link and labs a private buyer trial. Use
            existing startup credits first.
          </p>
          <LinkOut href="/briefs/partner-launch.md">
            Distribution and credits
          </LinkOut>
        </div>
        <div>
          <h3>Try policy training on Compute</h3>
          <p>
            Turn an approved replay into a task with a reset and a reward. Train
            one policy and test it on new scenes.
          </p>
          <LinkOut href="/briefs/replay-to-training.md">
            Training experiment
          </LinkOut>
        </div>
      </div>
    </>
  );
}

function Close() {
  return (
    <>
      <Title>Can a partner ship the next release?</Title>
      <p className="lead">
        I’d invite Lumen to try its own checkpoint, then repeat the test with
        two other teams.
      </p>
      <dl className="milestones">
        <div>
          <dt>Before invites</dt>
          <dd>
            <h3>Set the latency and cost targets</h3>
            <p>
              Measure the current stack. Agree on time to first frame, steering
              delay and a spend limit.
            </p>
          </dd>
        </div>
        <div>
          <dt>First players</dt>
          <dd>
            <h3>Open the waitlist</h3>
            <p>
              Review failed visits with the customer and match the bill to the
              minutes people played.
            </p>
          </dd>
        </div>
        <div>
          <dt>Next release</dt>
          <dd>
            <h3>Let the customer run the release</h3>
            <p>
              The customer’s engineers replay the failed scenes and deploy their
              next checkpoint.
            </p>
          </dd>
        </div>
      </dl>
      <p className="takeaway">
        I’d expand if <b>two of the first three teams</b> ship a second paid
        release on their own and meet their latency and cost targets.
      </p>
      <div className="references">
        <LinkOut href="/agents.md">Implementation backlog</LinkOut>
        <LinkOut href="/speaker-notes.md">Speaker notes</LinkOut>
        <LinkOut href="/evidence.md">Evidence</LinkOut>
      </div>
    </>
  );
}

export const chapters = [
  { id: "first-frame", title: "fal Serverless × WMA", Slide: Cover },
  { id: "decision", title: "What I’d ship first", Slide: Decision },
  {
    id: "readiness",
    title: "The proxy timed out before the GPU was ready",
    Slide: Sessions,
  },
  {
    id: "browser-trial",
    title: "The first frame came 10 seconds sooner",
    Slide: Proof,
  },
  { id: "economics", title: "A warm GPU can cost less", Slide: Cost },
  { id: "follow-ups", title: "What else I’d change", Slide: FollowOns },
  {
    id: "handoff",
    title: "Can a partner ship the next release?",
    Slide: Close,
  },
];
