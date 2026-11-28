# World Preview

Bring a photo, step inside it, and steer the scene. This fork deploys Matrix-Game 2.0 as a private fal WMA app. The browser uses React, TypeScript and WebRTC. The model runs in Python on fal.

[Open World Preview](https://world-preview-lab.vercel.app) · [Read the product recommendations](https://world-preview-fieldnotes.vercel.app) · [Deploy and run the demo](preview/README.md) · [Reproduce the browser benchmark](preview/tests/BROWSER-BENCH.md)

The demo requires an invite to start a GPU session. The deck, speaker notes, measurements and implementation backlog are open to read.

## What changed

- Visitors can choose their own image. It travels directly from their browser to a private fal runner over WebRTC. The first generated world uses that image.
- A short readiness job and an expiring admission ticket allow visitors to cancel or retry during a cold start. A second visit gets a busy response while someone is playing.
- The seed encoder detects when the complete causal cache stops changing on repeated zero inputs. The experiment compares the full 360-latent reference, on-demand blocks, and preparing the shorter equivalent result before play.
- Diagnostic mode marks input sequences on generated frames. The browser measures when those frames reach presentation. Reset advances the world generation and discards stale frames.

## What the visitor gained

On one ready H100, ten matched image uploads took a median 16.70 seconds to reach the first displayed frame with eager conditioning and 6.89 seconds with prefill. All 20 visits displayed a frame carrying the visitor’s turn. Median input-to-display was 1.10 seconds with eager and 1.09 seconds with prefill. A pilot should test whether that delay suits the customer’s interaction. [Measurements and study files](review/public/evidence.md)

## Code map

| Area | Entry point |
|---|---|
| Model, private world state and WMA contract | [Python runner](fal_demos/video/wma/matrix_game.py) |
| Seed conditioning and numerical comparison | [Encoder](fal_demos/video/wma/matrix_conditioning.py) |
| Fixed-seed action and GPU comparison | [Evaluation](fal_demos/video/wma/matrix_evaluation.py) |
| Admission, cancellation and signaling | [CPU service](preview/admission.py) and [Vercel gateway](preview/api/gateway.mjs) |
| Browser, controls and presentation metrics | [React client](preview/web/README.md) |
| Field notes, speaker notes and engineering briefs | [Presentation](review/README.md) |

The [stock revision](https://github.com/fal-ai-community/fal-demos/tree/ce5c9b07cff5d5753e33cbb1ccd2e6561b8c3514) supplies the model example. This fork preserves the other demos and their [original guide](UPSTREAM-README.md).
