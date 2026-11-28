# Evidence and source notes

November 27, 2026. These measurements cover stock Matrix-Game and the candidate adapters on a private fal account. The deck distinguishes observed runs, cost illustrations and proposed platform changes.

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

The chart compares elapsed durations, rounded to whole seconds. It uses the exact 306.88-second first setup for the cost illustration. The cost calculator holds H100 price and setup duration constant. Its interval runs from one disconnect to readiness for a second visitor. It adds eligible idle seconds and next setup if the idle tail expires. It excludes active play, termination, concurrent load and demand beyond the two visits. Results are hypotheses until reconciled with a metered cohort.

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
- The fal wordmark comes from the official WMA page. Public Sans and Chivo Mono ship under the SIL Open Font License. Local copies of each license are in assets/.

## Posted cost for the measured release window

Twenty visits produced 239.46 seconds of observed playback in 492.53 seconds of elapsed time. For that interval fal's Serverless usage API reported 480 H100-seconds ($0.6000) and 480 small CPU-seconds ($0.0144). The combined $0.6144 works out to **$0.154 per observed playable minute** for this short, sequential benchmark. The query covers both experiment arms. Longer visits, different arrival rates and cold boots change the denominator and the cost. The API's reported quantities differ from the elapsed stopwatch time.

Download the [billing window](./benchmarks/cohort-cost.json), [paired release runs](./benchmarks/release-pairs.json), [earlier progressive runs](./benchmarks/browser-pairs.json), [H100 check](./benchmarks/h100-quality.json) and [A100 check](./benchmarks/a100-quality.json). The [scene 4](./benchmarks/parity-4.json), [scene 6](./benchmarks/parity-6.json) and [scene 12](./benchmarks/parity-12.json) reports include full-horizon numerical parity and allocator measurements.
