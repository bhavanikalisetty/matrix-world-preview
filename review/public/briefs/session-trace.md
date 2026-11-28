# Join a visitor’s open attempt to the first displayed frame

Suggested owners: WMA browser SDK, signaling bridge, Serverless observability. Status: product proposal.

## Reproduce and instrument

Open the pinned Matrix-Game example on a fresh runner, then twice on a ready runner. Use default ICE and forced TURN. In two warm baseline sessions, SDK live preceded browser presentation by 447ms and 847ms. The runner network-info probe timed out on both while video continued. Inspect existing SDK lifecycle events, bridge status, runner IDs, app analytics and request tags before defining new data.

## Implementation

1. Assign an opaque intent ID on explicit Enter and a separate attempt ID on each fresh negotiation. Carry them through application logs and runner spans via documented metadata. Capture coarse phases such as capacity wait, model setup, signaling and media ready only when the component owns that fact. Expose unknown when necessary.
2. Add a sampled browser `first_presented_frame` event using the first generated video callback. Attach reset generation and model revision. Capture relative durations from local monotonic clocks. A stale event from an earlier peer or reset cannot complete a new attempt.
3. Preserve partial network stats with a missing-runner flag on timeout. Show a clean terminal reason such as user cancel, busy, fault or stream exhausted. Make terminal cleanup idempotent.
4. In diagnostic mode, match input sequence to generated chunk and browser display. Validate against a fixed-seed no-turn clip. Report unknown if the marker cannot be read. Avoid logging raw images, user input contents, candidate IP addresses and service credentials.
5. Add a session timeline to the existing app analytics and link to existing runner phases by ID. Allow dropping optional client telemetry. Avoid a per-frame production upload.

## Acceptance

- Warm, cold, relay-only, cancel-before-ready, busy and interrupted runs each end in one outcome. A retry retains the original intent and gets fresh signaling.
- Simulate a missing runner diagnostic. Preserve browser metrics and playable media.
- An explicit disconnect clears locally owned tracks, inputs, listeners and timers. The next visitor gets the free slot. A late callback cannot resurrect a closed world.
- Compare activation per 100 unique intended opens and time to diagnose a failed open. Include abandonment. Publish the denominator, sample size and app revisions, and monitor telemetry cost.
