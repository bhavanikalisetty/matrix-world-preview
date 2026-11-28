# Evidence and source notes

November 27, 2026. These measurements cover stock Matrix-Game and the candidate adapters on a private fal account. The recommendations draw on these runs. The credit experiment and policy training have not been tested.

## Stock configuration

- Upstream fal example revision `ce5c9b07cff5d5753e33cbb1ccd2e6561b8c3514`.
- Python 3.12 with fal 1.82.1. Browser SDK `@fal-ai/client@1.11.0-alpha.5`. Slow proxy observation used Node 23.6.0, Express 4 and `@fal-ai/server-proxy@1.2.1`.
- H100 with one active visitor per runner. Private scale policy for the test used min 0, max 1, warm buffer 0 and 60-second idle tail. Stock source permits two runners and has a 300-second tail.
- The same Mac and browser environment drove the baseline. No multi-region claim follows from these runs. ICE default permits the browser to pick a candidate pair. Only the forced-relay run establishes the media used a relay.

## Observations

| Observation | Value | Boundary |
|---|---:|---|
| Boot 1 pending | 5.66s | Serverless runner lifecycle |
| Boot 1 setup | 306.88s | Serverless runner lifecycle |
| Boot 1 pending to ready | 312.54s | Sum of pending and setup |
| Boot 2 setup | 11m 47s | New runner with persisted weights |
| Local proxy headers timeout during boot 2 | 302.827s | Browser attempt clock. Later fresh connection worked |
| Warm relay SDK live / first display | 2.170s / 3.017s | Same browser clock and attempt |
| Warm default SDK live / first display | 2.928s / 3.375s | Same browser clock and attempt |
| Warm relay presentation | 353 callbacks in 24.62s | 14.3 FPS, max gap 800ms, includes a reset |
| Warm default presentation | 307 callbacks in 20.40s | 15.0 FPS, max gap 425ms |
| Runner network-info probe | 10s timeout in two working sessions | Media continued. Root cause unknown |
| Price used in illustration | $0.00125 per H100-second | Dashboard rate at test time |
| Posted stock test charge | $1.767156 | Observed app usage after the baseline runs. Both runners reached DEAD and the active GPU count reached zero |

The first playground attempt ran while the revision was deploying. The second timeout came from the local proxy. Separate those failure paths. The second weight fetch took about seven seconds while complete setup took much longer. The logs alone cannot assign the remaining time to particular layers.

The proxy timeout and runner setup are separate elapsed durations from the same boot. Their clocks start at different events. It uses the exact 306.88-second first setup for the cost illustration. The cost calculator holds H100 price and setup duration constant. Its interval runs from one disconnect to readiness for a second visitor. It adds eligible idle seconds and next setup if the idle tail expires. It excludes active play, termination, concurrent load and demand beyond the two visits. Results are hypotheses until reconciled with a metered cohort.

## Instrumented H100 experiment

Candidate revision `893e8ff0-bd5f-45b9-b8e8-18427da9a150` used Skywork weights at `08c42d1a99e57e79df60a964bb815618cdf460f8`. One H100 80 GB, BF16 conditioning and 640 × 352 images. The eager path used the same seed implementation as the stock example. Timers synchronized CUDA at stage boundaries.

| Sequential candidate runner application span | Wall time |
|---|---:|
| Artifact resolution | 3.63s |
| Imports and configuration | 43.58s |
| Generator and decoder | 40.77s |
| Image encoder and CLIP | 50.73s |
| Warm-up | 22.89s |

The five spans sum to 161.60 seconds. They exclude platform bootstrap and scheduling. This is one candidate runner with a different revision from the two stock boots. A later candidate with revised warm-up used a different H100 runner. Its imports and configuration took 21.05s, generator and decoder 29.18s, and image encoder and CLIP 16.03s. The corresponding spans above took 43.58s, 40.77s and 50.73s. These individual boots do not identify a causal cold-start improvement.

| Seed conditioning observation | Result |
|---|---:|
| Full eager conditioning, two individual scenes | 10.82–10.88s |
| Time to first progressive block, two individual scenes | 0.066–0.067s |
| Complete progressive conditioning, three scenes | 0.9219–0.9225s |
| Full comparison, three scenes | All 20,275,200 latent values per scene equal, max error 0 |
| Allocated model baseline | 7,443.4 MiB |
| Peak torch CUDA memory allocated, eager / progressive | 14,927.6 / 9,597.3 MiB |
| Reserved torch CUDA pool | 16,872 MiB across paths |

These seed timings measure the VAE path. The shared CLIP image encode, first generation, media negotiation and browser display fall outside that timer. The memory measurements describe PyTorch allocations on this process and runner. They do not establish additional usable session slots. The first progressive block covers three temporal latent positions. A complete comparison covers all 360. All three scenes reached an unchanged zero-input encoder state at latent 32. Exact equality on these three seeds does not replace visual checks, steering or browser-level tests on new images.

## Earlier warm browser trial with progressive conditioning

The browser harness made ten pairs of warm starts, alternating modes and keeping input, noise seed and the session protocol paired. The study used unique photo starts rather than the cached default scene. Each of the 20 visits reached a generated frame with the expected generation marker and a sampled input marker during play. Markers establish that the generated frame corresponds to a specific input sequence. Visual motion and production user satisfaction require their own checks.

| Median per mode | Eager | Progressive |
|---|---:|---:|
| Enter to first correct marked frame | 18.780s | 7.959s |
| Keypress to first displayed frame carrying the sampled input | 1,015ms | 1,190ms |
| Displayed FPS | 16.55 | 15.49 |

The median entry time fell 57.6%. The corresponding input marker reached the display 175ms later in the progressive arm. Those medians describe ten warm visits per mode on one client. They do not establish a regional distribution, first-visit cold performance or simultaneous-session density. A separate real occupancy test sent a second visitor while the first still played. The second visitor received HTTP 409 and the original session kept working.

## Release default with prefill

Ten new matched pairs on a ready H100, one active visit at a time. Both arms used the configured default queue lead, default ICE, the same photo and noise seed within each pair, a headless Chromium client and a 12-second observation window. All 20 opens reached their correct marked frames and verified the sampled control. Timing starts at Enter and includes readiness, signaling, inference and presentation.

| Median per arm | Eager | Prefill |
|---|---:|---:|
| Enter to first correct marked frame | 16.703s | 6.889s |
| Keypress to first displayed input marker | 1,096.5ms | 1,086.2ms |
| Displayed FPS | 16.44 | 16.54 |
| Longest presentation gap per visit | 383.35ms | 391.60ms |
| Gaps longer than 500ms per visit | 0 | 0 |

The 58.76% reduction compares the medians of each arm. Small differences in median input latency and FPS carry no fleet-wide guarantee. Compare each variant only with its matched eager control. The previous progressive trial used different runs. An operator would still need regional clients, different checkpoints and real arrivals to choose launch targets.

| Pair | Eager entry (s) | Prefill entry (s) | Eager input (ms) | Prefill input (ms) | Eager FPS | Prefill FPS |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 17.925 | 7.274 | 945.3 | 1002.5 | 16.31 | 16.76 |
| 2 | 16.724 | 6.740 | 1153.2 | 1081.9 | 16.41 | 16.72 |
| 3 | 16.682 | 6.978 | 1083.9 | 1122.6 | 16.46 | 16.57 |
| 4 | 16.875 | 6.936 | 1113.4 | 1066.3 | 16.87 | 16.49 |
| 5 | 16.854 | 6.795 | 1100.6 | 1079.9 | 16.21 | 16.44 |
| 6 | 16.484 | 6.622 | 1085.5 | 1090.5 | 16.15 | 16.37 |
| 7 | 16.545 | 6.519 | 1141.7 | 1106.8 | 16.08 | 16.51 |
| 8 | 16.572 | 7.118 | 1107.3 | 1140.5 | 16.51 | 16.39 |
| 9 | 16.843 | 6.841 | 1092.4 | 1069.0 | 16.61 | 16.66 |
| 10 | 16.682 | 9.224 | 1086.2 | 1091.5 | 16.74 | 16.66 |

## Matched single-world generators

One world per GPU, same checkpoint, image, noise seed, action script and progressive conditioning. Each rollout produced 69 frames over six generation chunks. The rates below measure active generation. They exclude setup, idle, browser delivery and any unsuccessful arrival.

| GPU | Generated FPS | Tested price per GPU-second | Implied active cost per 1,000 frames |
|---|---:|---:|---:|
| H100 80GB | 15.78 | $0.00125 | $0.079 |
| A100-SXM4-40GB | 11.13 | $0.00111 | $0.100 |

For each row, multiply GPU price per second by 1,000 / generated FPS. These are single-world engine observations and illustrative active cost. Measure a real cohort's billed cost per playable minute before choosing production capacity.

On both GPUs, repeated neutral rollouts had zero mean absolute error on the sampled pixels across all six chunks. A scripted right turn at zero-based chunk 2 first changed sampled output in that same chunk. Earlier samples matched their neutral reference. On the H100, mean absolute difference at chunk 2 was 30.05 intensity units on a 0–255 scale. The result verifies control influence in this script. It does not score visual quality or directional accuracy across arbitrary photos.

## Developer integration observations

A scoped, submit-only API key could create a queue job. Reading both status and result then returned 404 on that request. The API preset worked. A server-side key with submit, read and cancel scopes completed the workflow. These observations describe the tested queue path. Document the narrow operations a real integration needs and keep the server-side credential out of browser code.

In a controlled browser test of the preview admission service, removing a fixed initial poll delay made the first readiness check run 49ms after Enter. A transient 503 recovered on the same attempt; an expired attempt returned 410 and stopped polling. This exercises the demo's recovery logic with controlled responses. The 49ms measures when the client sent the first check, not fal GPU startup.

## Product documentation and source

- [fal WMA](https://fal.ai/wma) and [WMA browser SDK](https://fal.ai/docs/documentation/development/wma-browser).
- [Serverless app analytics](https://fal.ai/docs/documentation/serverless/observability/app-analytics), [Serverless usage API](https://fal.ai/docs/platform-apis/v1/serverless/usage), [billing](https://fal.ai/docs/documentation/serverless/pricing) and [scaling](https://fal.ai/docs/documentation/deployment/scale-your-application).
- [World model deployment tutorial](https://fal.ai/docs/examples/video-generation/deploy-realtime-world-model) and [pinned fal example](https://github.com/fal-ai-community/fal-demos/blob/ce5c9b07cff5d5753e33cbb1ccd2e6561b8c3514/fal_demos/video/wma/matrix_game.py).
- [Upstream conditioning slice](https://github.com/SkyworkAI/Matrix-Game/blob/c7a88bfc039cd97695082484986e95b962390676/Matrix-Game-2/pipeline/causal_inference.py#L75) and [causal VAE](https://github.com/SkyworkAI/Matrix-Game/blob/c7a88bfc039cd97695082484986e95b962390676/Matrix-Game-2/wan/vae/wanx_vae_src/vae.py#L533).
- The fal wordmark comes from the official WMA page. The presentation uses Geist and Geist Pixel Square under the SIL Open Font License. Local license copies ship in assets/.

## Posted cost for the measured release window

Twenty visits produced 239.46 seconds of observed playback in 492.53 seconds of elapsed time. For that interval fal's Serverless usage API reported 480 H100-seconds ($0.6000) and 480 small CPU-seconds ($0.0144). The combined $0.6144 works out to **$0.154 per observed playable minute** for this short, sequential benchmark. The query covers both experiment arms. Longer visits, different arrival rates and cold boots change the denominator and the cost. The API's reported quantities differ from the elapsed stopwatch time.

Download the [billing window](./benchmarks/cohort-cost.json), [paired release runs](./benchmarks/release-pairs.json), [earlier progressive runs](./benchmarks/browser-pairs.json), [H100 check](./benchmarks/h100-quality.json) and [A100 check](./benchmarks/a100-quality.json). The [scene 4](./benchmarks/parity-4.json), [scene 6](./benchmarks/parity-6.json) and [scene 12](./benchmarks/parity-12.json) reports include full-horizon numerical parity and allocator measurements.

## Cold cancellation and two concurrent visitors

The H100 started with zero allocated runners. One browser began loading a personal image, cancelled during GPU setup and received HTTP 200 on release. A fresh Enter on the same page produced its first marked frame after 117.46s. A turn appeared after 1.24s. Restart acknowledged generation 2 and the session reached the model’s natural last frame. This is one real recovery after cancellation. [Cold recovery](./benchmarks/cold-recovery.json)

A separate private A100 experiment allowed two runners and one player per runner. Two Chrome pages selected different scenes and issued opposite turns. Serverless reported two distinct runners with one in-flight request each. Both pages displayed a frame carrying their input. First display took 62.81s and 5.60s. Latest marked inputs took 2.18s and 1.96s. The visitors ran on the same client machine, and this one overlap tests session isolation and routing. It gives no single-GPU density or steady-state latency estimate. The public demo keeps a one-visitor limit. [Two simultaneous players](./benchmarks/two-players.json)

## Loader memory and startup

The private loader experiment on an H100 kept the CLIP vision tower and VAE encoder used to condition an image. With the pinned checkpoint it omitted CLIP text processing and the conditioning wrapper’s unused decoder. The main generator still needs its own decoder. For scene 4, all 257 visual tokens and three latent positions matched bit for bit in BF16 in both run orders.

| Order | Stock load | Candidate load | Stock first feature extraction | Candidate first feature extraction |
|---|---:|---:|---:|---:|
| Stock first | 97.27s | 12.34s | 35.26s | 0.24s |
| Candidate first | 18.88s | 9.33s | 0.12s | 17.46s |

The stock conditioning modules occupied 2,520.1 MiB above baseline. The smaller loader occupied 1,308.0 MiB in both orders, freeing 1,212.1 MiB. First feature extraction depends heavily on which arm runs first. These timings cover two isolated loader comparisons on one image and a short prefix. The live demo uses the original loader. A release decision needs repeated full-app cold boots, representative images, the full horizon and measured time to first presentation. [Stock first](./benchmarks/vision-stock_first.json) · [Candidate first](./benchmarks/vision-candidate_first.json)

## Queue depth and input delay

These two exploratory comparisons used prefill and the same three uploaded fixtures. Each comparison alternated its arms. Each visit held one key, released it, and observed playback for 12 seconds. The experiment measured the first displayed key-down marker. Keep the two baselines separate.

| Baseline → tested lead | Median key-to-display | Median displayed FPS | Median count of gaps over 500ms per visit |
|---|---:|---:|---:|
| 12 → 3 frames | 1,134 → 875ms | 16.53 → 12.18 | 0 → 12 |
| 12 → 6 frames | 1,130 → 1,433ms | 16.66 → 13.66 | 0 → 0 |

All 12 measured visits activated. A three-frame queue brought the marked input to screen earlier but repeatedly stalled playback. Six frames also reduced cadence in this sample. Both exceeded our 5% maximum allowed median FPS loss. The default stays at twelve. The model generates blocks of up to twelve frames. Future tests can examine action sampling and chunk computation together. [Three-frame study](./benchmarks/queue-three.json) · [Six-frame study](./benchmarks/queue-six.json)

Two earlier harness attempts timed out before Enter or GPU admission. The harness requested config a second time during page startup. Two config responses could establish different device cookies before login. The harness now waits for the normal invite form and submits through the UI. These pre-entry failures are preserved separately. [Initial attempt records](./benchmarks/lead-entry-failures.json)

## Experiment spend and shutdown

Across the four assignment apps, the Serverless usage API showed $6.59 in posted charges at 2026-11-28 00:51:25 UTC. This includes the stock baseline, browser studies, horizontal capacity test and loader comparisons. At 2026-11-28 00:51:24 UTC, each app had zero active runners and zero allocated GPUs. Each warm floor remains zero. [Per-app totals and shutdown checks](./benchmarks/usage.json)

## Black frames during upward camera movement

On Pine heath, a visitor held the up arrow and saw a black band grow across the sky. We repeated the input with noise seed 42 and frame marking off. Chrome’s decoded video turned almost entirely black. Its last WebRTC report counted 864 decoded frames, zero dropped frames and zero lost packets. In that run, looking down brought the scene back. [Browser observations](./benchmarks/camera-browser.json)

The artifact also appeared in RGB pixels before the encoder. Held upward pitch made all 352 rows qualify as dark on Pine heath and Autumn road. Matched neutral runs gave zero dark rows. On each scene, the original eager conditioning and the optimized prefill produced identical RGB bytes across 357 frames. On Pine heath the pinned upstream inference loop matched all 141 frames tested. The model authors also document black screens during upward camera movement. [Raw frame study](https://github.com/bhavanikalisetty/matrix-world-preview/blob/main/preview/experiments/PITCH.md) · [Matrix-Game release notes](https://github.com/SkyworkAI/Matrix-Game/blob/c7a88bfc039cd97695082484986e95b962390676/Matrix-Game-2/README.md#tips)

The demo starts with a level camera. WASD moves through the scene and the left and right arrows turn. Visitors can enable **Look up and down** for the original vertical controls. In a live regression check, holding Up for six seconds in level mode sent zero upward commands. With tilt enabled, five seconds of holding Up made the sampled picture 100% dark. Restart restored the initial scene with 1.4% dark pixels. A single smaller upward command (+0.060 for one chunk) moved tracked features by 13–16 pixels in 320 × 176 thumbnails across six matched scene/seed pairs. None of those six runs developed a qualifying dark row in the 141 frames observed. Repeated taps, long sessions, Moonlit lake and personal images still need testing before we can offer a general bounded-tilt mode.

The model keeps generating while the visitor stands still. A world ends after 1,437 generated frames, which corresponds to roughly 92 seconds at the visitor’s observed 15.7 FPS if delivery keeps that pace. The final-frame event in the trace distinguishes that ending from a lost connection.

## Frame marking and input delay

The runner samples controls once per generation chunk. In diagnostic mode it writes a numbered strip into the decoded RGB buffer. The browser recognizes the number when the frame reaches its compositor. This records which frame first carried a control. A matched visual replay tests whether the scene actually moved.

On an H100 runner’s host CPU, the production stamp took 0.0203 ms median and 0.0209 ms p95 with the usual twelve-frame planar layout. The matched empty call took 0.00011 ms median across 20,000 samples. Stamping touches 2,304 pixels per generated frame. It adds no model pass or CUDA tensor. A full 1,437-frame world would use about 29 ms of host CPU time for stamping at that median. [Timing by memory layout](https://github.com/bhavanikalisetty/matrix-world-preview/blob/main/preview/experiments/pitch-results.json)

We timed the canvas draw and pixel read in a live Chrome session on an Apple M3 Max. Each revision ran four warm pairs with the checkbox off and on. The browser used Pine heath, a fixed noise seed and one right turn with a key release during a twelve-second playback window.

| With input measurement on | Read every frame | Read on demand |
| --- | ---: | ---: |
| Median pixel reads per visit | 201 | 35 |
| Median time in browser pixel reads per visit | 490.0 ms | 85.3 ms |
| Median time per pixel read | 2.6 ms | 2.5 ms |
| p95 time per pixel read | 3.6 ms | 3.6 ms |

The released browser checks the first frame of the world and checks again while an input is pending. It stops reading pixels once it finds the frame. All four marked visits measured a steering response. The on-demand revision delivered 17.00 FPS with measurement on and 16.93 FPS with it off at the median. These eight warm visits cover one browser, machine and action pattern. Frequent direction changes keep the reader active longer. Median read count fell 83% for this input pattern. [Per-visit results](./benchmarks/input-marker.json) · [Repeat the test](https://github.com/bhavanikalisetty/matrix-world-preview/blob/main/preview/tests/BROWSER-BENCH.md#measure-the-cost-of-frame-ids)

After the camera and marker studies, posted charges across the five assignment apps totaled **$9.00** of the $100 budget. At 5:21 p.m. Pacific on November 27, the account reported zero allocated GPUs and zero runners. All five apps had empty active-runner lists. The per-app GPU lookup omitted the two older study aliases from its metrics response. The account total supplied a second shutdown check. [Updated spend and allocation check](./benchmarks/camera-marker-usage.json)

## Moonlit lake under fast controls

We replayed the same bundled image, seed 42, H100 and prefill mode in Chrome. We left the first world still, held forward and right in the second, and tapped 64 times in the third. With no input the moon and shoreline lost definition within the first 14 seconds. The moving clips followed different paths. All three last inbound WebRTC samples reported zero dropped frames and zero lost packets. The longest foreground presentation gaps were 300, 333 and 283 ms respectively. The samples show both changing image quality and uneven delivery. [Matched browser frames](./benchmarks/moonlit-controls.jpg) · [Timings and counters](./benchmarks/moonlit-controls.json)

The image also deteriorated in the model’s RGB output with no controls pressed. The frame-9 cabin and shoreline broke into speckles by frame 165. Across 357 frames, prefill and eager conditioning gave identical RGB bytes. The first 141 frames also matched the pinned upstream inference loop byte for byte. This isolates the distortion for this image, seed and action script before WebRTC encoding. It leaves the separate delivery gaps open for investigation. [Raw frames before encoding](./benchmarks/moonlit-neutral-rgb.jpg) · [Per-chunk hashes](./benchmarks/moonlit-controls.json)

The fast run sent 128 press and release messages. Chrome presented 14 distinct marked sequences, then received the final-frame event about 70.6 seconds after the first displayed frame. The model generates nine frames in the first chunk and twelve in subsequent chunks. It samples held controls and recent taps together once per chunk. The count of visible markers reflects both input sampling and browser marker detection. A FIFO that replays every tap over later chunks would make the camera keep turning after release.

The original 87.96-second request returned HTTP 200. Its server logs did not record why the session closed. The current demo shows generated frames against the model limit and warns at 85%. Its browser export and terminal runner log share an opaque support code. The browser remembers the previous exit in the same tab. The runner records the cause it observed, generated frames, control-message count, chunks with new input and p95 model step time across up to 120 recent chunks. The browser captures playback totals before detaching the video. A generated frame, a decoded frame and a presented frame describe different points on this path. [WMA observability proposal](./briefs/session-trace.md)

We verified the release with one reset and six quick W taps in the second world. Chrome showed the near-end warning at 1,245 frames and the final count at 1,437. After reloading the tab, the previous visit still showed the same support code. Looking up that code in fal runner logs returned one terminal record covering two worlds, 1,458 generated frames total, 1,437 in the final world, reason `frame_limit`. The p95 generation step took 608.9 ms across the most recent 120 chunks. Chrome’s video element counted 1,444 total frames and 38 dropped across both worlds. That last measurement includes the reset and comes from a different browser API than inbound RTP counters in the three trials. [Release smoke test](./benchmarks/moonlit-controls.json)

After the Moonlit comparison and release test, all five assignment apps had zero active runners, and the account reported zero runners and zero GPUs at 5:48:45 PM Pacific on November 27. Posted Serverless spend across the five apps was $10.84 of the $100 budget. [Usage and allocation receipt](./benchmarks/moonlit-usage.json)
