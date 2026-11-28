# Benchmark first-image conditioning and session density

Suggested owners: model adapter, inference engineering and the customer’s checkpoint owner. Status: workload-specific experiment.

## Make model releases comparable

Give model teams a saved set of inputs, an accepted version and one command to compare a candidate. Pin the model revision, runtime, hardware and seed. Report time to first usable output, output quality, peak memory and metered cost per accepted output. For a world model, replay the same controls and report keypress-to-screen latency, frame gaps and cost per playable minute. For a batch image model, compare completed images on the same inputs. Save both results with the release so the team can rerun its tests on the next version.

Ship the prefill shortcut only on Matrix-Game revisions that pass the full conditioning comparison. Other encoders need their own measurements and quality thresholds. Keep the previous working version available.

## Baseline

In the pinned Matrix-Game example, admission uses one stateful session per runner. An image-cache miss conditions one image plus 1,436 blank frames for a 360-latent horizon. The first generation step consumes three latent positions. The upstream VAE uses one initial frame and groups of four. These shapes alone do not predict latency, memory or cost savings.

## Results available for this checkpoint

Three 640 × 352 image seeds matched the full eager output, with max error zero across all 20,275,200 latent values per scene. The complete progressive pass took 0.9219–0.9225 seconds. Peak allocated CUDA memory fell from 14,927.6 to 9,597.3 MiB with the same 7,443.4 MiB model baseline. The allocator reserved 16,872 MiB across the two paths. Keep these GPU-stage results separate from end-to-end entry latency and actual GPU density.

[Run conditions and evidence](../evidence.md)

Ten paired warm H100 browser starts per mode gave 20 correct marked activations. Eager and progressive medians were 18.780s and 7.959s to a first frame, 1,015ms and 1,190ms to the first displayed input marker, and 16.55 and 15.49 displayed FPS. That steering regression motivated a separate prefill experiment. In ten new matched warm pairs, eager and prefill medians were 16.703s and 6.889s to the correct frame, 1,096.5ms and 1,086.2ms to displayed input, and 16.44 and 16.54 FPS. All 20 visits activated. The release defaults to prefill. It finishes optimized conditioning before playback. Preserve the eager reference and repeat this test on the customer’s checkpoint, including metered cost and regional clients. One attempted second visitor received 409 while the original world continued. A matched six-chunk, 69-frame engine test produced 15.78 generated FPS on H100 and 11.13 on A100-SXM4-40GB. At the tested prices this implies $0.079 and $0.100 per 1,000 active-step frames. Confirm pixel parity and control influence on the same script, then measure the whole session bill.

## Instrument first

Record model imports, artifact resolution, host-to-device transfer, seed VAE and CLIP encode, cache initialization, warm-up, generation, decode and first displayed frame. Use synchronized CUDA events or synchronized span boundaries for GPU time. Report peak allocated and reserved VRAM and independent process/device memory if available. Separate runner boot from a cache miss on a warm runner. Keep revision, GPU, dtype, resolution, exact seed, action script and frozen input constant. Avoid a speedup claim based only on time inside a GPU kernel.

## Progressive conditioning experiment

Implement a prefix path under a flag only if eager conditioning materially delays a first visit. Preserve encoder feature cache, preprocessing, dtype and normalization across chunks. Resets and disconnects must clear the departing world's state. Keep eager mode as the reference. Never reuse an earlier visitor's generated state.

Compare first, middle and last conditioning blocks against the reference. Test fixed-seed controlled motion, reset and full-horizon play. Run paired uncached-image trials on the same warm configuration, in alternating order, with a proposed threshold of 20% lower median time to the first correct displayed frame across ten pairs. Disclose raw pairs and dispersion. Guard frame gaps, action adherence, image fidelity, total VRAM and metered cost per playable minute. A fast prefix can move work into the next block.

## Concurrency experiment

The sample stores KV caches on the shared pipeline. Do not simply raise `max_multiplexing`. Copying one cache object is insufficient. Inventory every mutable tensor, scheduler state, RNG, input queue, encoder/decoder cache and session callback.

Start with one session on one runner as the control. For two sessions, interleave two distinct images and conflicting action scripts. Confirm that each result matches its own single-session reference within pre-established tolerance. Reset and disconnect one world while the other continues. Stress peak VRAM including caches, allocator reservation and encoder temporary buffers. Check starvation and responsiveness in both sessions. Compare the result with two independent one-slot runners under identical arrivals. Treat failed admission and OOM as outcomes.

Choose multiplexing only if the worlds remain isolated and cost per playable minute improves at the same agreed action latency, entry reliability and quality. Scale across independent runners for overlapping visitors once verified capacity and demand justify it.

## Qualify a starting image for a live preview

Moonlit lake lost the cabin silhouette while the camera stood still. The drift appeared in raw GPU output on seed 42. Prefill matched eager across 357 RGB frames and the pinned upstream loop across 141. Chrome also recorded irregular presentation gaps. Track image quality and delivery timing separately. [Raw frames](../benchmarks/moonlit-neutral-rgb.jpg) · [Matched browser playbacks](../benchmarks/moonlit-controls.jpg)

For a customer launch, ask the team to choose representative starting images and how long each scene should stay recognizable. For every release, run idle, sustained forward movement, horizontal turns and a short input burst at several fixed seeds. Save frame strips at the same generated frame numbers. Have the team mark the first frame where a landmark breaks or a camera command moves in the wrong direction. Record the share of runs that meet the agreed play duration. Keep a held-out image set for release decisions.

If cadence is the issue, compare pacing profiles at the same GPU, scene, fixed actions and queue capacity. Track foreground p95 frame gap, marked input-to-display p95 and cost per playable minute together. A pacing change can smooth delivery at the expense of input delay. The three Moonlit browser runs test control patterns at a single pacing setting.
