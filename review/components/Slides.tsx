import type { ReactNode } from "react";

const demo = "https://world-preview-lab.vercel.app";
const github = "https://github.com/bhavanikalisetty/matrix-world-preview";

function Title({ children }: { children: ReactNode }) {
  return <h2 className="headline">{children}</h2>;
}

function LinkOut({ href, children }: { href: string; children: ReactNode }) {
  const external = href.startsWith("https://");
  return (
    <a
      className="source"
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
    >
      {children}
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

function Market() {
  return (
    <>
      <Title>Where fal can win</Title>
      <figure
        className="position-map"
        role="img"
        aria-label="Market positioning. The vertical axis runs from catalog models to a studio’s own model. The horizontal axis runs from model endpoints to managed player sessions. Higgsfield and fal Model APIs offer catalog endpoints. fal Worlds offers live catalog sessions. Modal and Baseten host a studio’s model. Daydream Scope and fal WMA stream video from a studio’s model to the browser. The proposed WMA adds recovery and cost per playable minute."
      >
        <div className="model-axis upper">Studio’s own model</div>
        <div className="map-plane" aria-hidden="true">
          <span className="delivery-axis endpoint">Model endpoint</span>
          <span className="delivery-axis session">Managed player session</span>
          <div className="map-quarter">
            <div className="map-names">
              <span>Modal</span>
              <span>Baseten</span>
            </div>
          </div>
          <div className="map-quarter interactive-quarter">
            <div className="wma-move">
              <strong className="wma-current">fal WMA today</strong>
              <i aria-hidden="true" />
              <strong className="wma-target">Proposed WMA</strong>
            </div>
            <div className="map-names">
              <span>Daydream Scope</span>
            </div>
          </div>
          <div className="map-quarter">
            <div className="map-names">
              <span>Higgsfield</span>
              <span>fal Model APIs</span>
            </div>
          </div>
          <div className="map-quarter">
            <div className="map-names">
              <span>fal Worlds</span>
            </div>
          </div>
        </div>
        <div className="model-axis lower">Catalog model</div>
      </figure>
      <p className="takeaway">
        A studio should be able to <b>deploy its model, send players a link and
        see what a minute of play costs.</b>
      </p>
      <div className="references">
        <LinkOut href="/appendix/market/">
          Compare platforms and sources
        </LinkOut>
      </div>
    </>
  );
}

function Decision() {
  return (
    <>
      <Title>What I’d ship first</Title>
      <ol className="priorities">
        <li>
          <span className="rank">1</span>
          <div>
            <h3>Wait for the runner before opening WebRTC</h3>
            <p>
              Let players cancel or retry while the model loads. Give support a
              trace for each visit.
            </p>
          </div>
          <span className="owner">WMA SDK</span>
        </li>
        <li>
          <span className="rank">2</span>
          <div>
            <h3>Ship prefill in the Matrix-Game example</h3>
            <p>
              Reuse the image encoder’s state. Check output quality and steering
              on each release.
            </p>
          </div>
          <span className="owner">Inference + Examples</span>
        </li>
        <li>
          <span className="rank">3</span>
          <div>
            <h3>Show when to keep a GPU warm</h3>
            <p>
              Use real traffic to compare GPU cost and player wait times across
              idle settings.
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
        Matrix-Game encodes a photo followed by 1,436 blank frames. Prefill
        reuses the encoder state once it repeats.
      </p>
      <div className="proof">
        <figure className="entry-chart">
          <figcaption>From Enter to first frame · median</figcaption>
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
          <p className="label">From keypress to screen · median</p>
          <strong className="numeral">
            1.09<span> s</span>
          </strong>
          <p>with prefill, down from 1.10 s</p>
        </aside>
      </div>
      <p className="takeaway">
        Prefill cut the median wait by <b>59%</b> and started faster in all ten
        pairs. Steering still took about a second.
      </p>
      <div className="references">
        <span>10 images · both versions on the same warm H100</span>
        <LinkOut href="/appendix/warm-starts/">Paired runs</LinkOut>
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
        My proxy held the connection open while the model loaded. On the slower
        of two cold starts, the request timed out.
      </p>
      <div className="diagnosis">
        <div>
          <p className="label">Proxy timeout</p>
          <strong className="numeral">5m 03s</strong>
        </div>
        <div>
          <p className="label">Runner setup</p>
          <strong className="numeral">11m 47s</strong>
        </div>
      </div>
      <figure className="recovery-test">
        <figcaption>Cold-start recovery test</figcaption>
        <p>
          I cancelled during setup and tried again. The first frame appeared{" "}
          <b>117 seconds later</b>, and I could steer.
        </p>
      </figure>
      <p className="takeaway">
        The client now polls until the runner is ready, then opens WebRTC. A
        player can retry while the GPU finishes setup.
      </p>
      <div className="references">
        <LinkOut href="/appendix/evidence/">Cold-start timings</LinkOut>
        <LinkOut href="/appendix/cold-starts/">Recovery test</LinkOut>
        <LinkOut href="/appendix/session-trace/">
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
        The cheaper idle setting depends on when the next player arrives.
      </p>
      <div className="cost-layout">
        <div className="unit-cost">
          <p className="label">Measured · 20 warm visits</p>
          <strong className="numeral">$0.154</strong>
          <h3>per playable minute</h3>
          <p>$0.6144 in GPU and CPU usage for 3.99 minutes of play.</p>
        </div>
        <div className="policy">
          <p className="label">Modeled · GPU cost between visits</p>
          <table>
            <caption className="sr-only">
              GPU cost and runner state at the next arrival
            </caption>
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
                <td>
                  $0.46<small>Cold start</small>
                </td>
                <td className="better">
                  $0.23<small>Warm</small>
                </td>
              </tr>
              <tr>
                <th>After 7 min</th>
                <td className="better">
                  $0.46<small>Cold start</small>
                </td>
                <td>
                  $0.76<small>Cold start</small>
                </td>
              </tr>
            </tbody>
          </table>
          <p>H100 at $4.50/hour. Each cold start adds 307 seconds of setup.</p>
        </div>
      </div>
      <p className="takeaway">
        In <b>Serverless Usage</b>, show cost per playable minute alongside the
        share of visitors who get in on time.
      </p>
      <div className="references">
        <LinkOut href="/appendix/serving-cost/">Metered charges</LinkOut>
        <LinkOut href="/appendix/serving-cost/#sim-title">
          Try the traffic simulation
        </LinkOut>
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
          <LinkOut href="/appendix/release-checks/">Docs fixes</LinkOut>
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
          <LinkOut href="/appendix/scene-quality/">
            View the frame sequence
          </LinkOut>
        </div>
        <div>
          <h3>Help partners find customers</h3>
          <p>
            Give studios a playable link and labs a private buyer trial. Use
            existing startup credits first.
          </p>
          <LinkOut href="/appendix/partner-launch/">
            Distribution and credits
          </LinkOut>
        </div>
        <div>
          <h3>Try policy training on Compute</h3>
          <p>
            Turn an approved replay into a task with a reset and a reward. Train
            one policy and test it on new scenes.
          </p>
          <LinkOut href="/appendix/replay-to-training/">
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
      <Title>Manage the session from entry to exit</Title>
      <p className="lead">
        fal ran my model and connected the browser. I still had to build
        recovery, test the first frame and calculate what a minute of play cost.
      </p>
      <div className="closing-results">
        <section>
          <h3>Time to first frame</h3>
          <p className="closing-value">6.9 s</p>
          <p>
            Down from 16.7 s on a warm H100, a 59% reduction. Steering still
            took 1.09 s.
          </p>
        </section>
        <section>
          <h3>Cold starts per 100 visits</h3>
          <p className="closing-value">25</p>
          <p>
            Down from 100 in the simulation. With 75 short gaps between visits,
            the five-minute timeout also saved $10.02.
          </p>
        </section>
      </div>
      <p className="takeaway">
        <b>Ship recovery in the WMA client first.</b> Make it the default when
        more players reach a first turn on two models within the agreed latency
        and cost limits.
      </p>
      <p className="adoption">
        Then track whether studios use fal for their next paid release.
      </p>
      <div className="references">
        <LinkOut href="/appendix/serving-cost/#sim-title">
          Change the simulated traffic
        </LinkOut>
        <LinkOut href="/appendix/implementation/">Rollout criteria</LinkOut>
      </div>
    </>
  );
}

export function Appendix({
  standalone = false,
}: { standalone?: boolean } = {}) {
  return (
    <>
      {standalone ? (
        <h1 className="headline">Appendix</h1>
      ) : (
        <Title>Appendix</Title>
      )}
      <div className="appendix-index">
        <section>
          <h3>Experiments</h3>
          <LinkOut href="/appendix/cold-starts/">
            Cold starts and recovery
          </LinkOut>
          <LinkOut href="/appendix/warm-starts/">
            Ten matched warm starts
          </LinkOut>
          <LinkOut href="/appendix/serving-cost/">
            Serving costs and traffic simulation
          </LinkOut>
          <LinkOut href="/appendix/scene-quality/">
            Moonlit lake frame study
          </LinkOut>
        </section>
        <section>
          <h3>Product decisions</h3>
          <LinkOut href="/appendix/market/">Market comparison</LinkOut>
          <LinkOut href="/appendix/implementation/">
            Recommendations and rollout criteria
          </LinkOut>
          <LinkOut href="/appendix/evidence/">
            Test methods and source data
          </LinkOut>
        </section>
      </div>
      <div className="agent-file">
        <div>
          <h3>For coding agents</h3>
          <p>
            Implementation tasks, source files, test data and acceptance checks.
          </p>
        </div>
        <a className="source" href="/agents.md">
          agents.md
        </a>
      </div>
    </>
  );
}

export const chapters = [
  { id: "first-frame", title: "fal Serverless × WMA", Slide: Cover },
  { id: "market", title: "Where fal can win", Slide: Market },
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
    title: "Manage the session from entry to exit",
    Slide: Close,
  },
  { id: "appendix", title: "Appendix", Slide: Appendix },
];
