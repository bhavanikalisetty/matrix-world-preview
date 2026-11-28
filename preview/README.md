# World Preview

Choose a photo, enter the scene and move with WASD. The arrow keys turn the camera. Open Diagnostics to measure when a specific input reaches the video. A single visit gets one world on a private GPU. The presentation and its agent briefs are in [review](../review).

## Run the two services

Use Python 3.12 and Node 22 or newer. Install the pinned fal CLI in a fresh environment and sign in with the account that owns the deployment. Run these commands from the repository root.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
pip install 'fal[wma]==1.82.1' httpx pillow
fal auth login
PYTHONPATH=. fal deploy fal_demos/video/wma/matrix_game.py::MatrixGameApp --app-name matrix-world-preview --auth private --reset-scale
PYTHONPATH=. fal deploy preview/admission.py::PreviewAdmission --app-name world-preview-admission --auth private --reset-scale
```

The H100 runs the pinned Matrix weights at 640 × 352. Loading and warming the model can take several minutes. The small CPU service owns a single short-lived visitor lease. The two services scale to zero. Their authenticated APIs accept calls only from the operator or the preview gateway.

## Connect the browser

Create a Vercel project with `preview` as its root. The checked-in Vercel config installs and builds the React/TypeScript client and serves the same-origin signaling gateway. For development, configure the following **server-only** variables in an ignored `.env.local` or in the hosting environment, then run `vercel dev` from `preview`.

| Variable | Purpose |
|---|---|
| `FAL_KEY` | Key with `models:requests:submit`, `models:requests:read` and `models:requests:cancel`. Confirm a queued readiness request can be read with the same key. |
| `FAL_APP_ID` | Your account and GPU app, such as `your-account/matrix-world-preview`. |
| `FAL_ADMISSION_APP` | Your account and private CPU app, such as `your-account/world-preview-admission`. |
| `PREVIEW_INVITE` | A random invite code. Give it to the people testing the live GPU. |
| `PREVIEW_SECRET` | A separate random signing secret, at least 32 random bytes. |

The optional serving-cost panel reads fal’s Serverless Usage API through the invite-protected gateway. Set the server-only `FAL_USAGE_KEY` with `billing:usage:read`. The gateway fixes the filter to the GPU and admission apps and returns only their metered seconds and USD totals for the chosen window. Usage queries do not wake either service.

The public page works without an invite. An invite unlocks signaling for this app only. The gateway stores admission in signed HttpOnly cookies, uses an exact allowlist for fal URLs and keeps the fal key on the server. It submits one short GPU readiness job and polls it before WebRTC negotiation. Each short poll survives independent proxy and hosting time limits. Cancelling an attempt releases its seat and asks the queue to cancel pending work. fal may finish setup already in progress. The idle timer then reclaims the runner.

Personal images stay in the browser until Enter. The browser normalizes and re-encodes one JPEG, then sends it over the encrypted WebRTC control channel. The runner accepts only 640 × 352 JPEGs up to 36 KiB. The application does not store customer images or reuse their conditioning across sessions. fal's account-level retention settings apply independently.

## Diagnose a visitor report

Open **Diagnostics → Export trace** in the affected demo tab. The trace includes the visitor’s browser timing, last generated frame count and a support code once the data channel opens. If they already started another session or reloaded the page, **Previous visit** keeps the last exit reason and support code in that tab.

Open the Serverless app’s Logs page and search for the support code. The `world_session_end` JSON record includes the request ID, reason, per-session and final-world frame counts, number of control messages, number of chunks that sampled a new input and model step p95 in milliseconds. The p95 covers up to 120 recent generation steps, including decode and transfer to host memory. Queueing and WebRTC happen after that interval. Keep the code as a log field, outside aggregate metric labels.

`frame_limit` means the model completed its current world. `generation_error` means the worker raised an exception. `session_closed` means session cleanup stopped generation before the runner identified a more specific cause. Check the browser trace for Leave or a connection event. A process crash may prevent the closing record from being written. Use the request ID and existing runner lifecycle logs in that case. Exported playback counters come from the browser’s video element and can differ from the number the model generated.

## Bring a private checkpoint

Start with the smallest local inference call your research team trusts, one representative image and one action script. Keep the browser and gateway while changing the Python engine. Declare the real media track types and sizes in the WMA contract.

| Customer-owned code | fal integration point | Check before inviting anyone |
|---|---|---|
| Load pinned dependencies and weights | `MatrixGameApp.setup` and `Engine.load` run once per runner | A new runner can resolve the intended revision, fit in memory, and report separate setup stages. |
| Normalize an initial observation and initialize private world state | `Engine.new_world` | Two distinct inputs produce their own first frames. A reset clears the previous visitor's state. |
| Advance the world with a sampled control | `Engine.step` returns video frames and advances recurrent state | A fixed action first changes the expected chunk. The browser sees a marked response within the team's target. |
| Close or exhaust a world | `WorldSession` cancels generation, releases media, joins the worker, and returns the slot | A new visitor can open a fresh world after a normal end, cancellation, disconnect and retry. |

For an audio-producing checkpoint, add the output audio track on both the model contract and the browser's receive list before negotiation. Give audio and video a common timeline. Test interruption, audio underruns and A/V skew through TURN. A video-only Matrix world has no audio source.

Choose a pilot with the customer. Agree on the activation denominator, action-to-display target, target networks and a dollar ceiling per playable minute. Test the customer's second checkpoint under the same browser contract and record how long it takes to roll back. For a European launch, measure from the actual target networks and confirm data locations with fal before promising them.

## Live demo

```sh
python preview/warm_window.py --minutes 95
```

If you use uv, `uv run --python 3.12 preview/warm_window.py --minutes 95` starts the same window with its dependencies. Sign in to the fal account first. Start the window about 20 minutes before the call. Open the hosted app, play one frame, send one turn, and leave so the seat is free. The operator script polls the CPU service and lightly exercises readiness only while the GPU is idle. Exiting the script stops the pulses. A crash or closed terminal also stops them. The managed warm floor stays at zero.

```sh
fal apps runners matrix-world-preview --state pending setup running idle --json
fal apps gpus matrix-world-preview --json
```

For a live code change, the turn sensitivity is `CAMERA_STEP` in the Python app. The queue depth, first-scene selection, control semantics and diagnostic markers have separate code paths. The stable app alias follows the active revision. `fal apps list-rev matrix-world-preview` lists the revisions used for rollback.

## Test and reproduce

```sh
PYTHONPATH=. python -m unittest discover -s preview/tests -p 'test_world.py'
npm --prefix preview/web ci
npm --prefix preview/web run build
npm --prefix preview/web test
```

The [browser benchmark](tests/BROWSER-BENCH.md) uses a real browser, matched image crops, marked controls and alternating experiment order. The operator-only GPU endpoints `/benchmark` and `/evaluate` compare full conditioning tensors and fixed-seed steering or cadence. Use a dedicated idle runner. Neither endpoint is available through the browser gateway. To repeat the hardware comparison, deploy the same file to a separate private alias with `MATRIX_MACHINE_TYPE=GPU-A100` in the deploy environment. Use a single session on each GPU while comparing. The two-player experiment used two A100 runners with one player each. Sharing one GPU would require private decoder, KV and RNG state plus a scheduler that can meet both users' frame deadlines. [Measured cases](../review/public/evidence.md)

[fal WMA browser guide](https://fal.ai/docs/documentation/development/wma-browser) · [Scaling reference](https://fal.ai/docs/documentation/deployment/scale-your-application) · [Serverless billing](https://fal.ai/docs/documentation/serverless/pricing)
