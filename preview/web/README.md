# World Preview browser

Choose a source image, open a private WMA session, then steer Matrix-Game with WASD and the arrow keys. On a touch screen, hold the movement or camera buttons. Fullscreen keeps those controls in reach. The camera button saves the current generated frame as a local postcard.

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
4. A confirmed setup enables playback measurement. Movement uses held controls and activation edges. Key release, loss of focus, tab hiding and pointer cancellation clear held inputs. A world reset invalidates the previous generation's diagnostic markers.

## Read the numbers

| Metric | Boundary |
| --- | --- |
| First displayed frame | Enter to the first eligible video compositor callback after the runner confirms the selected world. In marker mode the generation must match. The callback provides expected display time. |
| Displayed frame rate | Difference in presented-frame counts divided by elapsed time in a rolling two-second foreground window. |
| Longest frame gap | Largest observed interval between consecutive foreground presentations. A skipped compositor callback makes its interval ambiguous. The trace export reports the skipped callback count. |
| Input to display | The elapsed time from sending a numbered control to the first displayed frame carrying that sequence. This measures when the model sampled the input. Evaluate visible steering with a fixed-seed action comparison. |

Open **Diagnostics** before entering to enable markers or require a TURN relay. **Check route** asks the WMA client for the selected network path. A failed probe leaves playback running. **Export trace** writes timestamps, approved event names, numeric stage durations, GPU allocations and the route category. The export omits photos, network addresses, cookies and session credentials. GPU memory here means allocated tensor memory at sample time.

The diagnostic marker uses 24 horizontal cells of eight pixels each. Its fields run from most significant bit to least significant bit. Four sync bits identify the marker, four bits identify the generation modulo 16, and sixteen bits carry the input sequence. The marker is visible in the video when diagnostics enable it.

## Reproduce a benchmark

A deterministic run can use `?debug=1&mode=eager&lead=12&noiseSeed=123`. Valid conditioning modes are `eager`, `progressive`, and `prefill`. Omit `mode` to use the deployment default. Valid queue leads are 3, 6, or 12 frames. Add `relay=1` to require TURN. Open each comparison in the same browser and viewport with the same image, seed, route policy, lead, and marker setting. The benchmark driver in [the test directory](../tests/BROWSER-BENCH.md) records a separate media observation.

The browser exposes `window.worldDiagnostics()` for the harness. It returns an independent copy of the current public measurements and sanitized events. It cannot change the session.
