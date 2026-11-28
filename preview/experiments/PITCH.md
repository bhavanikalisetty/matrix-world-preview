# Check a dark band during upward camera movement

Use the private `PitchStudy` app to inspect Matrix-Game's raw model output. It reads the streaming decoder's 640×352 RGB frames before the browser, WebRTC codec, relay, debug marker or page layout can change them. The pinned Matrix-Game release documents a brief black-screen artifact during upward camera movement. [Upstream release notes](https://github.com/SkyworkAI/Matrix-Game/blob/c7a88bfc039cd97695082484986e95b962390676/Matrix-Game-2/README.md#L67)

```sh
PYTHONPATH=. fal deploy preview/experiments/pitch_artifact.py::PitchStudy \
  --app-name matrix-pitch-study --auth private --reset-scale
```

Submit to `YOUR_ACCOUNT/matrix-pitch-study/inspect` through an authenticated fal client. Use an isolated runner and stop it after testing. The experiment caps capacity at one H100, uses a floor of zero and a 60-second idle tail. Results include only bundled scene footage.

```json
{"scene":4,"mode":"prefill","seed":42,"amplitude":0.1,"start":2,"hold":18,"chunks":30,"pulse_every":1}
```

- `scene` selects Pine heath (4), Autumn road (6) or Moonlit lake (12). `mode` selects optimized `prefill`, stock `eager`, or the pinned interactive `upstream` inference loop. Each call resets the model and CUDA random seed. `upstream` uses the same eager seed conditioning as the app so preprocessing differences cannot confound the loop and decoder test. It substitutes scripted actions and in-memory frame capture for keyboard prompts and file writes. The upstream reference keeps decoded float frames, so its test stops at twelve chunks.
- `amplitude` is the pitch value placed in the existing two-axis mouse condition. Upstream maps up to `+0.1`, down to `−0.1`, and neutral to zero. `start` and `hold` count model chunks. By default the first block displays 9 frames and each later block displays 12. Set `pulse_every` to 4 for a single commanded chunk in every four during a hold. [Pinned action map](https://github.com/SkyworkAI/Matrix-Game/blob/c7a88bfc039cd97695082484986e95b962390676/Matrix-Game-2/pipeline/causal_inference.py#L15)
- `metrics` reports a SHA-256 for every complete uncompressed RGB chunk. The strict dark-band measure counts contiguous horizontal rows where at least 95% of pixels have all three 8-bit channels at or below 24. `rows75` uses 75% coverage. `dark_fraction` measures all near-black pixels, and `luma_profile` gives the mean brightness of sixteen horizontal strips in the last frame. Inspect the JPEG thumbnails alongside these numbers because shadows and natural night scenes can also contain dark pixels.
- For the origin test, compare chunk hashes on matched seeds and actions across `eager`, `prefill` and `upstream`. For a mitigation test, compare held pitch, neutral, short and gentle inputs on the same scene. Compare continuity and visible camera intent before changing the user controls. A clamp on requested pitch counts limits input; it cannot recover the true 3D camera angle from a generated world.

## Results on the H100

The raw decoder reproduced the black sky on both bundled scenes. With seed 42 and sustained +0.1 pitch, every eager RGB byte matched prefill over 357 frames per scene. On Pine heath, the pinned upstream interactive loop also matched all 141 reference frames tested using the same prepared conditioning, noise and inputs. The example uses the upstream temporal mask, CLIP/VAE normalization, decoder cache initialization and final RGB conversion. The public example’s integer center crop can differ by one source pixel from upstream’s float crop. Holding conditioning constant isolates the generation and decoder paths in this comparison.

| Seed 42, maximum strict dark-band height | Pine heath | Autumn road |
|---|---:|---:|
| Neutral throughout | 0 rows | 0 rows |
| +0.1 held for 18 chunks | 352 rows | 352 rows |
| +0.1 for one chunk | 62 rows | 31 rows |
| +0.075 for one chunk | 0 rows | 6 rows |
| +0.060 for one chunk | 0 rows | 0 rows |

On Pine heath, quarter-strength pitch (+0.025) held for 18 chunks preserved the picture but moved matched background features by at most 0.1 pixel at half resolution. Pulsing +0.1 every fourth chunk still produced a full-height dark band. A single +0.060 chunk followed by neutral gave a measurable look-up on Pine heath and Autumn road. All six scene/seed combinations (42, 7 and 9472) produced zero dark rows under both thresholds across 141 frames each. Compared with their neutral runs, the scene centers moved down by approximately 13–16 pixels on 320×176 thumbnails, consistent with an upward camera turn.

This bounded result applies to one upward command from the starting orientation. Repeated taps can accumulate pitch, and this study did not test arbitrary uploads, Moonlit lake or a universally safe camera angle. A level-camera default suits a preview that accepts any image. Free tilt can expose the original checkpoint behavior for evaluation. A product that adopts bounded tilt needs a way to track accumulated commands, a recovery path and trials on its own image set. [Structured results](pitch-results.json)

### Cost of the diagnostic marker

The production marker writes 24 eight-pixel cells across the top 12 rows. On the H100 host CPU, 20,000 calls using a representative twelve-frame planar layout took **20.28 µs median and 20.93 µs p95** per frame. The matched empty Python call took **0.11 µs median and 0.16 µs p95**. The frame strides were `(640, 1, 2703360)` bytes for a 352×640×3 NumPy view. Packed RGB took 16.68 µs median and 17.08 µs p95. The measurement covers the host write only. Browser canvas sampling, transmission and encoding have their own costs. [All tested layouts](pitch-results.json)

### Reproduce the Moonlit lake stationary replay

Set `scene` to 12, `seed` to 42 and `amplitude` to 0. Run 30 chunks in prefill and eager modes, then twelve in upstream mode. Compare each chunk’s SHA-256 and inspect the saved thumbnails at identical frame numbers. In this run the cabin and shoreline degraded in the raw decoded RGB frames. All 357 frames matched eager and the first 141 matched the pinned upstream loop. [Frames 9, 165 and 357](../../review/public/benchmarks/moonlit-neutral-rgb.jpg) · [Hashes and browser observations](../../review/public/benchmarks/moonlit-controls.json)
