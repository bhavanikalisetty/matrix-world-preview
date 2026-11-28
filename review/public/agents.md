# fal Serverless × WMA implementation backlog

Each recommendation below has a suggested owner, a starting point in the code and an acceptance check. The public example is the reference implementation. Start by checking the current fal SDK and platform behavior against the pinned versions in the evidence. Platform changes belong in their owning repositories.

[Recommendations](https://fal-serverless-wma-recs.vercel.app/#decision) · [Public source](https://github.com/bhavanikalisetty/matrix-world-preview) · [Measurements and sources](./evidence.md)

## Work in this order

| Priority | First deliverable | Suggested owner | Completion check |
|---|---|---|---|
| 1. First playable visit | Publish the verified WebRTC client and a support-code lookup that shows how the runner ended. | WMA SDK, Developer Experience, Serverless observability | Reproduce a cold start, busy seat, cancel, normal leave, lost connection and model exhaustion. Show the first generated frame and usable control when play succeeds. Record an explicit unknown when an observer disappears. |
| 2. Model release benchmarks | Ship the saved browser comparison with the verified Matrix-Game prefill, the original encoder and a fallback. | Inference and Examples | Match all conditioning values on pinned fixtures. Repeat the warm browser comparison and check steering delay, cadence and image quality before release. |
| 3. GPU idle policy | Join play intervals and failed opens to the same app, revision and metering window. Replay the actual arrivals under two idle policies. | Serverless Billing and Analytics | Reconcile GPU and admission charges to the bill within stated rounding and posting lag. Show cost per playable minute and the fraction of visitors meeting the agreed entry deadline. Handle zero playable minutes. |

### 1. Connect when the GPU is ready and trace failures

Start with the [session trace contract](./briefs/session-trace.md) and [docs release checks](./briefs/release-checks.md). Inspect `preview/web/src/session.ts`, `preview/api/gateway.mjs`, `preview/admission.py` and `fal_demos/video/wma/matrix_game.py` in the [reference repository](https://github.com/bhavanikalisetty/matrix-world-preview). The demo already has cancellation, generation-scoped input markers, a support code, bounded progress, a terminal summary and a previous-visit receipt. Show these events together in request details and ship the tested entry flow in the WMA client.

**Small changes to ship with the example**

- **Docs:** Pin a Python and JavaScript pair that passed real cold and warm playback. Show submit, read and cancel scopes and keep the fal credential in the proxy. Exercise expired credentials and explain the observed 404 on a submit-only key.
- **SDK:** Preserve browser route information when the runner probe times out. Offer forced TURN as a pre-session diagnostic. Return the partial result with a reason, and clean up peers on retry.
- **Playground:** Make leaving the viewer and ending the session distinct actions. Show when settings lock, when the GPU is preparing, when controls become available, and why a world ended. Keep a clear recovery action in the player.
- **Monitoring:** Define first display at browser presentation. Count activation after an intended visit reaches its first correct frame and a sampled control. Mark hidden-tab intervals separately. Count visits with no recorded end separately. A missing event cannot identify the cause.
- **Release test:** Start with zero runners. Play, cancel during a cold start, retry, force relay, restart, disconnect and check that another visitor gets the slot. Verify the floor, the runner’s terminal state and the account GPU count. Keep synthetic client tests separate from metered GPU trials.

### 2. Benchmark each model release

Inspect `fal_demos/video/wma/matrix_conditioning.py`, the Matrix-Game adapter and its conditioning tests in the reference repository. The eager encoder handles one real frame followed by 1,436 blanks. Reuse the tail only after the complete causal encoder state repeats on zero input. Compare the full tensor with eager on supported checkpoints and seed images. Keep eager available as a fallback for a pipeline that fails parity or cannot establish a stable state. Add fixed-seed browser checks for action influence, input-to-display, delivered FPS and gaps. Recheck the new image path and reset across two distinct images. [Matched release runs](./benchmarks/release-pairs.json) · [Model benchmark brief](./briefs/model-benchmark.md)

Save the baseline, candidate, approved inputs and test thresholds together. Run the same release suite on the next revision. Track the time the model team spends on its second launch and whether it uses fal for paid serving again. For a new architecture, keep the comparison protocol and choose output checks that fit the model.

### 3. Put cost next to latency

Follow the [cohort cost brief](./briefs/cohort-cost.md). Preserve the difference between customer-visible Marketplace frame units, the app owner’s metered GPU and CPU costs and an end player’s usable minutes. Release an operator-only preview with explicit observation windows. Include cold setup, play, shared idle and failed attempts in cost attribution. Show unallocated amounts and missing client data. Keep low/typical/high occupancy scenarios available for the in-house comparison. A simulated cheaper policy can still miss the partner’s entry deadline.

The demo’s **Cost per playable minute** reads the [metered usage record](./benchmarks/cohort-cost.json). It shows GPU and admission CPU costs across the same 20 warm visits as the deck. The invite-protected demo also shows posted GPU and CPU charges for the last 1 to 30 minutes through `preview/usage.mjs`. The default window ends when the visitor leaves. The separate live GPU estimate starts at confirmed readiness. A per-visit accounting view still needs to allocate cold setup and shared idle time.

### Follow-up work for partner releases

Use the [model benchmark brief](./briefs/model-benchmark.md). Start with bundled images, then add private fixtures with explicit rights and consent. Match mode pairs by input, seed and hardware. Report browser response, FPS, gaps, quality failures and cost. The demo proved numerical parity for its own conditioning shortcut. Recheck compatibility before applying it to another model. Record a useful failure as an expected test case and show the partner how to approve or reject a candidate.

Use the [partner launch brief](./briefs/partner-launch.md) for the waitlist path, a private buyer trial, opt-in open-weight distribution and credit rules. Get the partner’s permission before any public listing or story. Each offer needs one attributable paid or retained outcome.

### Extend the session API to automated evaluations

My benchmark used a browser. Dream Labs tested WMA on a robot that sent camera frames to its model and received actions back over WebRTC. I’d also let a team run a simulation from code and compare releases. [Dream Labs on fal](https://fal.ai/case-studies/dream-labs) · [Evaluation and training pilot](./briefs/replay-to-training.md)

For a first pilot, have a robotics lab supply a simulated grasp, the actions its model accepts and a way to score success. Run it live, then repeat the task without a display. Enforce the lab’s action bounds and step limit in the runner. Reject an out-of-range command before applying it. After a connection loss, expose the last confirmed step and stop the run if its state is unknown. Track the reason it ended, latency per step and total compute cost. Compare successful grasps per attempt and cost per successful grasp across releases, including spend on failed attempts.

## Later experiments

| Work item | Entry condition | Evidence to collect |
|---|---|---|
| Smaller image-conditioning loader | Full-horizon parity and repeated cold boots on representative customer images | First browser frame, peak allocated and reserved memory, startup cost and model quality. The isolated loader saved 1,212 MiB in one tested case. |
| Two players per GPU | Private decoder, KV and RNG state plus a scheduling mechanism | Overlap two sessions, reset and disconnect one, compare both against their single-player reference and check p95 input response, cadence and billed cost. Two separate runners already handled two players. |
| Continuous audio and video | A partner checkpoint that actually emits audio | First audible sample, A/V skew, underflows, reconnects, TURN and cost per usable minute. Matrix-Game in this pilot produces video. |
| European player cohort | Confirm the partner’s region, data processing requirements and fal placement capabilities | Regional first frame, steering response, relay route, failures and export permissions. Make a launch commitment only after a regional test. |
| Headless environment and policy training | A partner-approved reward, resettable task, permissioned fixtures and a separate budget | Compare held-out task success, cost per successful rollout and impact on live play. [Compute pilot and stop criteria](./briefs/replay-to-training.md) |

## Validate the launch goal

The goal is for a researcher to deploy a model in seconds and be ready to serve millions of users. Time a deployment from model submission until an external client receives valid output. Record any advance packaging or warm capacity the test uses. To qualify the audience size, specify concurrent sessions, arrivals, regions and session length, then verify startup success, response time and cost at that load. The Matrix-Game trial measured one model at small scale.

Ship a default retry or fallback only after a second model passes the same failure test. Model teams can opt their sessions into private evals and RL training. Reuse the operational fix across WMA and keep each team’s training data within its project.

## Decide whether to make recovery the WMA default

WMA SDK owns an opt-in version of the reference client. Test it against the current client on Matrix-Game and a second world model. Match app revision, runner state, region and traffic within each model. Set the minimum worthwhile improvement, warm first-frame limit and cost ceiling before collecting results. Keep all intended visits in the denominator. A retry belongs to the same visit. Report cold first-turn success with counts and uncertainty, warm first-frame latency, GPU cost per playable minute, and GPU usage after cancel. Verify seat release by admitting the next visit. Investigate missing telemetry separately.

Expand when both models show the agreed improvement and stay within limits. Fix capacity leaks before expanding. Keep a rollback switch for the client. Later, track whether teams can deploy another checkpoint without FDE intervention.

## Market comparison and traffic simulation

Use the [market brief](./briefs/market-position.md) for alternative products and sources. The [capacity simulation](https://fal-serverless-wma-recs.vercel.app/appendix/serving-cost/#sim-title) models 100 sequential one-minute visits with 180s or 420s between visits. Reproduce its inputs in `review/components/CapacitySimulation.tsx`. Hold 306.88s setup and $0.00125 per GPU-second constant. With 75 short gaps, verify $53.36 against $43.34 and 100 against 25 cold starts. Test both endpoints and the policy crossover between 56 and 57 short gaps. Market share, customer conversion and retention need field data.

## Sources for program and platform claims

[WMA and optional Gallery co-sell](https://fal.ai/wma) · [Startup Program eligibility and tiers](https://fal.ai/startup-program) · [Lemonpeel customer story](https://fal.ai/blog/lemonpeel-the-stories-closest-to-home) · [Hosted open-weight Krea release](https://blog.fal.ai/introducing-the-flux-1-krea-dev-on-fal/) · [fal community examples](https://github.com/fal-ai-community/fal-demos) · [fal Compute](https://fal.ai/docs/documentation/compute)
