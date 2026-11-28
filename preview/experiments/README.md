# Load only the image-conditioning weights

The private experiment measures a possible reduction in Matrix-Game startup time and GPU memory. The serving app already has a streaming video decoder. Its separate image-conditioning loader also constructs a VAE decoder, a CLIP text tower and a tokenizer. The image path uses the VAE encoder, its projection, and CLIP's visual tower. Both arms run the pinned `encode_video` and public tiled VAE `encode` functions on the same image.

The candidate builds CLIP on PyTorch's `meta` device, removes the unused text tower, and strict-loads the complete visual state dict. It retains the upstream architecture, image preprocessing, final transformer block and normalization. For the VAE, it keeps the original constructor and scale constants, removes the unused decoder, and strict-loads the encoder and projection. It preserves the stock FP16-to-BF16 conversion order. It maps the existing checkpoints when the file format and filesystem support mmap. No converted weights or weight packs are written. [Pinned CLIP implementation](https://github.com/SkyworkAI/Matrix-Game/blob/c7a88bfc039cd97695082484986e95b962390676/Matrix-Game-2/wan/vae/wanx_vae_src/clip.py#L507) · [Pinned Wan VAE](https://github.com/SkyworkAI/Matrix-Game/blob/c7a88bfc039cd97695082484986e95b962390676/Matrix-Game-2/wan/vae/wanx_vae_src/vae.py#L607) · [PyTorch checkpoint loading](https://docs.pytorch.org/tutorials/recipes/recipes/module_load_state_dict_tips.html)

## Run privately on fal

This app requires the Matrix demo's already-populated `/data/matrix-game-2` cache on the same account. Run on a separate H100 when it will not compete with a live demo. The app caps capacity at one runner, scales to zero and uses a 30-second idle period. If the pinned code or weights are missing, the experiment exits. It never clones, downloads or updates the serving cache.

```sh
PYTHONPATH=. fal deploy preview/experiments/vision_loader.py::VisionLoaderStudy \
  --app-name matrix-vision-loader-study --auth private --reset-scale
```

Submit a queued request to `YOUR_ACCOUNT/matrix-vision-loader-study/compare` using the same authenticated fal client as the rest of the demo. Run `stock_first`, then `candidate_first`. Use new runners or alternate the order across independent boots. Check actual billed usage and confirm the runner shuts down after testing.

```json
{"order":"stock_first","scene":4,"latent_positions":3}
```

`scene` can select any of the 17 pinned scene images. `latent_positions` controls the VAE validation prefix, between 1 and 12. The app checks the git revision before the comparison and the SHA-256 of each checkpoint after timing. Both hashes cover the full file. The CLIP checkpoint is 4.77 GB and the VAE checkpoint is 0.51 GB in decimal units. The hash read adds wall time to the request and can warm subsequent reads. It does not enter either arm's stage timing. [Pinned files](https://huggingface.co/Skywork/Matrix-Game-2.0/tree/08c42d1a99e57e79df60a964bb815618cdf460f8)

## Read the result

Counting the full pinned architecture on the meta device removes 634,233,588 parameters, equivalent to 1,209.7 MiB of BF16 storage. This calculation covers weights only. CUDA allocation and the cold-start improvement require measurements on the target runner. A local reduced-width BF16 check using synthetic checkpoint weights produced bitwise-identical visual tokens and VAE latents on CPU.

`arms` reports each loader's synchronized wall time, first dual-feature extraction time, GPU residency, allocator-tracked peak memory during load, and process RSS sampled every 50 ms. The reference features return to CPU before the next loader runs. The result includes maximum and mean errors for both visual tokens and VAE latents. `parity_passed` requires finite, bitwise-identical outputs on the selected input. The test exercises only the image-conditioning interface, so the candidate cannot replace a text- or decoder-enabled pipeline without further work.

Compare both run orders. Imports occur before the stage timers, the second arm can benefit from filesystem caching, and CPU RSS reflects the process allocator. Run independent cold boots of the full serving app before attributing an improvement in visitor entry or owner cost. Faster startup and lower resident memory also require separate decisions: a smaller single-session footprint changes the bill only if it reduces billed time or allows a cheaper configuration that still meets the playback targets.

## H100 results

The isolated candidate reduced resident GPU allocation above baseline from 2,520.1 to 1,308.0 MiB in both run orders. The full-checkpoint visual tokens and short VAE prefix matched bit for bit. Stock-first and candidate-first loader timings differed, especially on first feature extraction. The production adapter keeps its original loader while full cold-boot tests remain open. [Run-order comparisons](../../review/public/evidence.md#loader-memory-and-startup)
