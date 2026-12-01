import type { ReactNode } from "react";
import { topics } from "../app/appendix/topics";

const demo = "https://world-preview-lab.vercel.app";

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
        aria-label="The vertical axis runs from catalog models to a team’s own model. The horizontal axis runs from model endpoints to managed live sessions. Higgsfield and fal Model APIs offer catalog endpoints. fal Worlds offers live catalog sessions. Modal and Baseten host a team’s model. Daydream Scope and fal WMA support live streams from a team’s model. The proposed WMA adds startup recovery, release tests and cost per session."
      >
        <div className="model-axis upper">Team’s own model</div>
        <div className="map-plane" aria-hidden="true">
          <span className="delivery-axis endpoint">Model endpoint</span>
          <span className="delivery-axis session">Managed live session</span>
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
        In the Dream Labs test, a robot sent camera images to its model over WMA
        and got its next action back.
        <b>
          {" "}
          I’d have fal retry failed starts, test each release and show teams
          what each session cost.
        </b>
      </p>
      <div className="references">
        <LinkOut href="/appendix/market/">
          Compare platforms and sources
        </LinkOut>
        <LinkOut href="https://fal.ai/case-studies/dream-labs">
          fal’s Dream Labs case study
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
            <h3>Wait for the GPU before connecting</h3>
            <p>
              Show progress during setup. Open WebRTC when the runner is ready
              and let the player retry if the connection fails.
            </p>
          </div>
          <span className="owner">WMA SDK</span>
        </li>
        <li>
          <span className="rank">2</span>
          <div>
            <h3>Test each model release against the last</h3>
            <p>
              Replay the same inputs. Compare image quality, time to first frame
              and how quickly controls respond.
            </p>
          </div>
          <span className="owner">Inference + Examples</span>
        </li>
        <li>
          <span className="rank">3</span>
          <div>
            <h3>Use real traffic to set the GPU idle timeout</h3>
            <p>
              Show what each setting would cost and how many players would wait
              for a GPU to restart.
            </p>
          </div>
          <span className="owner">Serverless Analytics</span>
        </li>
      </ol>
    </>
  );
}

function Sessions() {
  return (
    <>
      <Title>My proxy timed out during GPU setup</Title>
      <div className="diagnosis">
        <div>
          <p className="label">From request to proxy timeout</p>
          <strong className="numeral">5m 03s</strong>
        </div>
        <div>
          <p className="label">From runner setup to ready</p>
          <strong className="numeral">11m 47s</strong>
        </div>
      </div>
      <p className="chart-note">
        Both timings come from the slower of two cold starts.
      </p>
      <div className="recovery-test">
        <h3>Open WebRTC when the runner is ready</h3>
        <p>
          I started with zero GPUs, canceled during setup and tried again. The
          first frame appeared 117 seconds after I retried.
        </p>
      </div>
      <div className="references">
        <LinkOut href="/appendix/cold-starts/">Cold-start tests</LinkOut>
        <LinkOut href="/appendix/session-trace/">SDK proposal</LinkOut>
      </div>
    </>
  );
}

function Proof() {
  return (
    <>
      <Title>Prefill cut the first-frame wait by 59%</Title>
      <p className="lead">
        Matrix-Game’s encoder kept processing blank frames after its state
        stopped changing. Prefill skips that work.
      </p>
      <div className="proof">
        <figure className="entry-chart">
          <figcaption>From Enter to first displayed frame · median</figcaption>
          <div className="bar-row">
            <span>Original</span>
            <div className="bar-axis">
              <div className="bar original" style={{ width: "100%" }}>
                <b>
                  16.70<span>s</span>
                </b>
              </div>
            </div>
          </div>
          <div className="bar-row">
            <span>Prefill</span>
            <div className="bar-axis">
              <div
                className="bar prefill"
                style={{ width: (6.89 / 16.7) * 100 + "%" }}
              >
                <b>
                  6.89<span>s</span>
                </b>
              </div>
            </div>
          </div>
        </figure>
        <aside className="result">
          <p className="label">Keypress to screen · median</p>
          <strong className="numeral">
            1.09<span> s</span>
          </strong>
          <p>with prefill, versus 1.10 s before</p>
        </aside>
      </div>
      <p className="takeaway">
        Prefill was faster on all ten crops from the three starting photos.
      </p>
      <div className="references">
        <span>20 warm visits on one H100</span>
        <LinkOut href="/appendix/warm-starts/">Paired results</LinkOut>
        <LinkOut href="/appendix/model-benchmark/">Release checks</LinkOut>
      </div>
    </>
  );
}

function Cost() {
  return (
    <>
      <Title>Three minutes idle cost less than a restart</Title>
      <figure className="policy policy-matrix">
        <table>
          <caption>Simulated GPU cost between visits</caption>
          <thead>
            <tr>
              <th scope="col">Idle timeout</th>
              <th scope="col">Next player in 3 min</th>
              <th scope="col">Next player in 7 min</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">1 minute</th>
              <td>
                $0.46<small>Restart GPU</small>
              </td>
              <td className="better">
                $0.46<small>Restart GPU</small>
              </td>
            </tr>
            <tr>
              <th scope="row">5 minutes</th>
              <td className="better">
                $0.23<small>GPU still warm</small>
              </td>
              <td>
                $0.76<small>Restart GPU</small>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Lower-cost choice</th>
              <td>Keep warm · half the cost</td>
              <td>Shut down · save $0.30</td>
            </tr>
          </tfoot>
        </table>
        <figcaption>
          One H100 at $4.50/hour. Restarting takes 5m 07s in this simulation.
        </figcaption>
      </figure>
      <div className="metered">
        <strong>15.4¢</strong>
        <div>
          <b>Measured cost per playable minute</b>
          <p>
            20 warm visits. GPU and CPU usage totaled $0.6144 for 3.99 minutes
            of play.
          </p>
        </div>
      </div>
      <div className="references">
        <LinkOut href="/appendix/serving-cost/#sim-title">
          Try different arrival patterns
        </LinkOut>
        <LinkOut href="/appendix/serving-cost/">Usage records</LinkOut>
      </div>
    </>
  );
}

function FollowOns() {
  return (
    <>
      <Title>Help teams test and share a live model</Title>
      <div className="follow-ons">
        <div>
          <h3>Show which permissions the API key needs</h3>
          <p>
            My key could start a job but couldn’t read its status. Show
            developers how to grant submit, read and cancel access.
          </p>
          <LinkOut href="/appendix/release-checks/">
            Quick-start changes
          </LinkOut>
        </div>
        <div>
          <h3>Catch scene drift before release</h3>
          <p>
            The cabin broke apart with the camera still. Check how long it stays
            recognizable on the next release.
          </p>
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
          <h3>Put a live model in a buyer’s hands</h3>
          <p>
            Generate a demo when a team deploys. Let the team share a public
            link or invite buyers to try their own images privately.
          </p>
          <LinkOut href="/appendix/partner-launch/">
            Partner launch plan
          </LinkOut>
        </div>
        <div>
          <h3>Use real sessions for evals and training</h3>
          <p>
            Save a real input and the result the team expects. Test it on each
            release, then let an agent try new actions in the same scene on fal
            Compute.
          </p>
          <LinkOut href="/appendix/replay-to-training/">Compute pilot</LinkOut>
        </div>
      </div>
    </>
  );
}

function Close() {
  return (
    <>
      <Title>From research to millions&nbsp;of&nbsp;users in seconds</Title>
      <div className="release-handoff">
        <section>
          <h3>What model teams bring</h3>
          <p>Their world model</p>
          <div>
            WMA connects a world model to an app or a robot. In this demo,
            one H100 served one visitor at a time.
          </div>
        </section>
        <section>
          <h3>What fal should manage</h3>
          <p>Serving and training</p>
          <div>
            Generate a demo, scale inference and handle retries and fallbacks.
            Show latency and cost. Let teams choose which inputs to replay
            as evals or use for RL training on fal Compute.
          </div>
        </section>
      </div>
      <div className="references">
        <LinkOut href="/appendix/implementation/">How to test launch time and scale</LinkOut>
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
        {[
          {
            title: "Experiments",
            pages: [
              "cold-starts",
              "warm-starts",
              "serving-cost",
              "scene-quality",
            ],
          },
          {
            title: "Platform and SDK",
            pages: [
              "market",
              "session-trace",
              "model-benchmark",
              "release-checks",
            ],
          },
          {
            title: "Pilots and handoff",
            pages: [
              "partner-launch",
              "replay-to-training",
              "implementation",
              "evidence",
            ],
          },
        ].map(({ title, pages }) => (
          <section key={title}>
            <h3>{title}</h3>
            {pages.map((slug) => (
              <LinkOut key={slug} href={`/appendix/${slug}/`}>
                {topics[slug].title}
              </LinkOut>
            ))}
          </section>
        ))}
      </div>
      <div className="agent-file">
        <div>
          <h3>Follow-up · RL field notes</h3>
          <p>
            What happened when I spent the remaining ~$80 in fal credits on a
            real browser-agent RL loop, and six changes for fal Compute and
            Serverless.
          </p>
        </div>
        <a className="source" href="/rl/">
          /rl/
        </a>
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
    title: "My proxy timed out during GPU setup",
    Slide: Sessions,
  },
  {
    id: "browser-trial",
    title: "Prefill cut the first-frame wait by 59%",
    Slide: Proof,
  },
  {
    id: "economics",
    title: "Three minutes idle cost less than a restart",
    Slide: Cost,
  },
  {
    id: "follow-ups",
    title: "Help teams test and share a live model",
    Slide: FollowOns,
  },
  {
    id: "handoff",
    title: "From research to millions of users in seconds",
    Slide: Close,
  },
  { id: "appendix", title: "Appendix", Slide: Appendix },
];
