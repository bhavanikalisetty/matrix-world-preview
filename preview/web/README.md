# World Preview browser

Choose a source image, open a private WMA session, then steer Matrix-Game with WASD and the arrow keys. The startup panel shows the session slot, GPU readiness, WebRTC connection and first frame. The movement controls appear when a configured world reaches the screen. Fullscreen keeps the image and controls together. The camera button saves the current generated frame as a local postcard.

## Run the browser build

Use Node 22 or later.

```sh
npm ci
npm test
npm run build
```

Serve `public/` through the preview gateway for live sessions. A static server can display the interface, switch scenes, crop an image, or expand the viewport. Live entry needs the same-origin gateway, the private fal deployment and a valid invite. The browser never receives the server's fal credential.

## Follow an entry through the code

1. `src/main.tsx` renders the session controls, local image picker, metrics and trace. Selecting a photo prepares it locally. Enter starts admission.
2. `src/media.ts` center-crops to 640 × 352 and encodes a JPEG within 36 KiB. This fits a base64 image and its setup envelope within 64 KiB. The browser keeps the crop in memory. Enter sends it on the encrypted control channel.
3. `src/session.ts` admits an attempt, checks readiness immediately, and opens WMA after the runner reports ready. The client sends setup as its first control. A temporary readiness failure retries the same ticket. Cancel aborts opening and releases the attempt. An active visit refreshes its lease every 20 seconds.
4. The gateway reports the readiness job as queued or running when fal supplies that state. The setup panel uses those events. Elapsed time starts at Enter and continues across startup phases.
5. A confirmed setup enables playback measurement. Movement uses held controls and activation edges. Key release, loss of focus, tab hiding and pointer cancellation clear held inputs. A world reset invalidates the previous generation's diagnostic markers.

## Read the numbers

| Metric | Boundary |
| --- | --- |
| First displayed frame | Enter to the first eligible video compositor callback after the runner confirms the selected world. In marker mode the generation must match. The callback provides expected display time. |
| Displayed frame rate | Difference in presented-frame counts divided by elapsed time in a rolling two-second foreground window. |
| Longest frame gap | Largest observed interval between consecutive foreground presentations. A skipped compositor callback makes its interval ambiguous. The trace export reports the skipped callback count. |
| Input to display | The elapsed time from sending a numbered control to the first displayed frame carrying that sequence. This measures when the model sampled the input. Evaluate visible steering with a fixed-seed action comparison. |

Set **Measure input delay** before entering when you want a keypress-to-screen measurement. The browser matches a numbered control to its first displayed marked frame. A world can take two minutes to open and then respond to steering in one second. The first number includes startup. Both clocks include browser presentation.

Leave **Force TURN relay** off for normal play. ICE can select a direct route or a TURN relay. Force it on before entry to test a relay-only connection, for example from an office network that blocks direct UDP. The signaling service must still be reachable. If a session ends, enter again to negotiate a fresh connection. **Check route** asks the WMA client for the selected network path. A failed probe leaves playback running. **Export trace** writes timestamps, approved event names, numeric stage durations, GPU allocations and the route category. The export omits photos, network addresses, cookies and session credentials. GPU memory here means allocated tensor memory at sample time.

The diagnostic marker uses 24 horizontal cells of eight pixels each. Its fields run from most significant bit to least significant bit. Four sync bits identify the marker, four bits identify the generation modulo 16, and sixteen bits carry the input sequence. The runner writes the 192 × 12 strip in place after the existing GPU-to-CPU frame transfer. This takes 24 NumPy slice writes per generated frame and allocates no model tensors. At entry and after a restart, the browser reads one 192-pixel RGBA row per visible presentation until the generation matches. For a control, it reads until it sees the matching input sequence or a later sampled control. Between inputs it counts presented frames without reading pixels. The browser retains up to 256 pending control timestamps. Diagnostic events also report preparation time, sampled chunk timings and current CUDA tensor allocation.

**Estimated GPU cost** updates while the demo holds a ready GPU. It multiplies the browser’s time from confirmed readiness through the end of the visit by the measured H100 rate. It includes connection setup and play. Cold setup, CPU and idle time after exit are outside this estimate.

**Demo serving cost** shows posted usage across both demo services. After you unlock the demo, move the slider to see the last 1 to 30 minutes. The default is five. The window follows the clock during play and stays fixed at exit. Choose **Through now** to include the idle time that follows exit. Refresh usage to pick up charges posted later.

**Cost per playable minute** uses the same [metered benchmark](https://fal-serverless-wma-recs.vercel.app/appendix/serving-cost/) as the deck. Expand **Cost breakdown** to see GPU and admission CPU charges. The benchmark covers 20 visits on a warm GPU. The browser cannot attribute shared idle time or read charges for the current visit.

## Reproduce a benchmark

A deterministic run can use `?debug=1&mode=eager&lead=12&noiseSeed=123`. Valid conditioning modes are `eager`, `progressive`, and `prefill`. Omit `mode` to use the deployment default. Valid queue leads are 3, 6, or 12 frames. Add `relay=1` to require TURN. Open each comparison in the same browser and viewport with the same image, seed, route policy, lead, and marker setting. The benchmark driver in [the test directory](../tests/BROWSER-BENCH.md) records a separate media observation.

The browser exposes `window.worldDiagnostics()` for the harness. It returns an independent copy of the current public measurements and sanitized events. It cannot change the session.

## World duration

Matrix-Game generates up to 360 latent frames per world in 120 chunks. The first chunk decodes to nine video frames and the others decode to twelve, for 1,437 video frames total. The world advances while you stand still. Wall time depends on generation and delivery speed. Restart returns to the selected image. The session trace records when the model reaches its last frame.

Walking and turning use held inputs. The browser starts with a level camera. **Look up and down** enables the original up and down controls. If a black band fills the sky, look down or restart. The upstream model can generate black rows during upward movement. [Raw model and browser comparisons](https://fal-serverless-wma-recs.vercel.app/appendix/scene-quality/)

During startup the guide rotates every six seconds while the tab is visible. Select a dot to change tips. With reduced motion enabled, tips advance manually. Apps can edit the four cards in `src/EntryGuide.tsx`. Startup status and Cancel stay available. The guide leaves as soon as the first frame appears.
