# Trace a playable session from Enter to exit

Suggested owners: WMA browser SDK, signaling bridge, Serverless observability. Status: product proposal.

## Reproduce and instrument

Open the pinned Matrix-Game example on a fresh runner, then twice on a ready runner. Use default ICE and forced TURN. In two warm baseline sessions, SDK live preceded browser presentation by 447ms and 847ms. The runner network-info probe timed out on both while video continued. Inspect existing SDK lifecycle events, bridge status, runner IDs, app analytics and request tags before defining new data.

## Implementation

1. Assign an opaque intent ID on explicit Enter and a separate attempt ID on each fresh negotiation. Carry them through application logs and runner spans via documented metadata. Capture coarse phases such as capacity wait, model setup, signaling and media ready only when the component owns that fact. Expose unknown when necessary.
2. Add a sampled browser `first_presented_frame` event using the first generated video callback. Attach reset generation and model revision. Capture relative durations from local monotonic clocks. A stale event from an earlier peer or reset cannot complete a new attempt.
3. Preserve partial network stats with a missing-runner flag on timeout. Show a clean terminal reason such as user cancel, busy, fault or stream exhausted. Make terminal cleanup idempotent.
4. In diagnostic mode, match input sequence to generated chunk and browser display. Validate against a fixed-seed no-turn clip. Report unknown if the marker cannot be read. Avoid logging raw images, user input contents, candidate IP addresses and service credentials.
5. Add a session timeline to the existing app analytics and link to existing runner phases by ID. Allow dropping optional client telemetry. Avoid a per-frame production upload.

## Give apps a startup event they can use

Expose the current startup phase, elapsed time and cancellation to the app. The demo shows a player guide while the runner starts. A research lab could show its own controls or examples. The first displayed frame dismisses the guide immediately. A slow or hidden guide must never delay playback. Measure cold and warm time from Enter to the first displayed frame. Break out queue, runner setup, signaling and generation before deciding where to cut the wait.

## Acceptance

- Warm, cold, relay-only, cancel-before-ready, busy and interrupted runs each end in one outcome. A retry retains the original intent and gets fresh signaling.
- Simulate a missing runner diagnostic. Preserve browser metrics and playable media.
- An explicit disconnect clears locally owned tracks, inputs, listeners and timers. The next visitor gets the free slot. A late callback cannot resurrect a closed world.
- Compare activation per 100 unique intended opens and time to diagnose a failed open. Include abandonment. Publish the denominator, sample size and app revisions, and monitor telemetry cost.

## Diagnose a world that ended during play

A visitor tapped rapidly on Moonlit lake and reported a sudden exit. The request returned HTTP 200 after 87.96 seconds. The runner logs had no terminal reason. A fixed-seed replay received the model’s final-frame event after 64 quick taps. The original visit lacked the evidence to make that attribution.

**Ship first.** Add a WMA session outcome to the existing request detail. Give the browser a shareable support code. Link it to the attempt, request and runner under dashboard access controls. Preserve each observer’s account. The runner can report the model reaching its frame limit or a generation error. The browser can report Leave, a transport failure or a final-frame event. If the peer disappears without a reason, keep the cause unknown. Deduplicate summaries on retry. A browser that closes abruptly may never submit its record.

**Fields.** On the producer, count generated frames, sampled chunks with new input, and valid control messages. Attach a model step p95 with its sample count. On the consumer, keep first presentation, foreground frame gaps and browser-reported drops. Add inbound packet loss and freeze duration when the SDK has them. Keep unavailable metrics null. Let support inspect the last generated, handed-off and displayed counts independently. They measure different stages.

**Cost and privacy.** Store one terminal summary per observer and sample detailed timelines on demand. Keep high-cardinality support codes in logs, outside metric labels. Log counts. Exclude images, raw keys, SDP and ICE addresses. Start with opt-in browser reporting and document retention.

**Acceptance.** End a fixed-seed session by reaching the frame cap, clicking Leave, then by interrupting connectivity in three separate trials. Each trial should have a distinguishable client outcome and a matching runner record when cleanup executes. Count unknowns explicitly. Track the share of playable sessions with a known exit cause and the median time support takes to diagnose a reported exit. Monitor event bytes per session and browser frame gaps as instrumentation ships.

The demo implements the support code, separate browser and runner summaries, generated-frame progress and a local last-visit receipt. fal already exposes request and runner logs, analytics, drains and GPU metrics. The product proposal adds the browser’s view to those existing tools. [Demo replay](../benchmarks/moonlit-controls.json) · [Existing Serverless observability](https://fal.ai/learn/serverless/production-serverless-gpu-inference)
