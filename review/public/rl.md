# Running an RL loop with fal credits

In my Matrix-Game case study, I proposed running headless rollouts and policy training on fal Compute ([pilot brief](/appendix/replay-to-training/)). That study only tested live serving and fixed action replays.

Afterwards, I spent the remaining ~$80 in fal credits running a real post-training and evaluation pipeline. I collected verified demonstrations, trained `Qwen/Qwen3.5-9B` with SFT and on-policy RL, and benchmarked six frontier models across live headless-Chrome tasks in ten web apps.

Here is where fal worked well, why the GPU training itself moved to Modal, and six changes that would keep RL teams on fal end to end.

## Where the credits went (and why GPU training left fal)

| Workload | Platform | Measured spend | What happened |
|---|---|---:|---|
| Teacher trajectory collection (`249` episodes, `92` verified passes) | fal OpenRouter (`qwen3.8-max`, `deepseek-v4.1-flash`) | `$54.86` | Worked well through one key. After I fixed browser UI blockers, `qwen3.8-max` ran `$0.12–$0.26` per episode. `deepseek-v4.1-flash` collected 11 passing L2 traces for `$0.50` (`$0.028`/ep). |
| Open-model frontier evals (`24` tasks each + `397B` `12` tasks) | fal OpenRouter (`deepseek-v4.1-flash`, `glm-5.3-flash`, `qwen-3.5-397b`) | `$4.43` | Fast and cheap. `deepseek-v4.1-flash` (`$0.71`) and `glm-5.3-flash` (`$0.80`) ran `$0.026–$0.038` per episode across all 24 tasks. |
| Closed-model L1 and partial L2 evals (`12` episodes) | fal OpenRouter (`claude-fable-5-2`, `gpt-6.2-astra`, `gemini-4-neon`) | `$11.78` | Expensive on long multi-turn context. `claude-fable-5-2` cost `$0.259`/step on short 8-step L1 runs, versus `$0.134`/step on Anthropic's native cached API for 21-step L2–L4 runs. |
| Early diagnostic probes and retries | fal OpenRouter | `~$9.00` | Single-episode schema, vision, and timeout checks before full sweeps (`~$1.45` credit left). |
| Stage 1 SFT, two on-policy RL runs, and 24-task vLLM evals (`Qwen3.5-9B` and `Qwen3.8-27B`) | Modal (`1× H100`, `1× B200`) | `~$16.00` | 6-min SFT (`~$0.65`), H100 RL (`$6.81`), B200 RL (`$6.69`), and 4-min vLLM evals (`$0.46–$0.79`). Every job tore down to zero GPUs on exit. |

The RL pipeline worked. On 24 unseen live-Chrome tasks across four difficulty tiers, `Qwen/Qwen3.5-9B` climbed from `0/24` strict pass (base) to `2/24` (SFT) to `3/24` (`100%` on Frontier L1, `3.4×` gated reward, 95% paired bootstrap CI `[+0.005, +0.243]`) in RL round 1. In round 2, the same 9B model passed a sealed out-of-distribution L2 task, the only Qwen model I tested (`9B`, `27B`, or `397B`) to pass an L2 task on that split.

The product lesson for fal is blunt. **fal won the API-routed data and open-model eval spend, then lost the GPU training and vLLM eval spend to Modal while I still had fal credits in the account.**

## Six things fal should build for RL and agent teams

### 1. Add per-second ephemeral GPU jobs between Serverless and Compute

RL post-training falls into the gap between fal's two GPU products. fal Serverless targets stateless request/response inference. In my Matrix-Game test, a cold H100 boot took 5m 07s to 11m 47s while the proxy timed out at 5m 03s ([cold-start data](/appendix/cold-starts/)). fal Compute targets manually provisioned, hourly billed clusters.

My RL loop ran in bursts of 4 to 70 minutes on one GPU: 6-minute SFT, 4-minute 24-task vLLM eval, 65-minute on-policy RL run, then instant shutdown to zero GPUs. On Modal, a persistent volume kept base weights, LoRA adapters, and compiled Triton kernels warm between jobs, cutting a full 24-task eval to `$0.46`.

**Build this:** Ship a single-command `fal jobs run` (and Python SDK) primitive billed per second, backed by mounted persistent volumes and automatic teardown on exit or dollar cap. Without warm volumes and automatic teardown, teams pay startup tax on every short experiment and train elsewhere.

### 2. Ship co-located rollout and training images (vLLM sleep/wake and verified kernels)

Online RL spends most of its wall clock generating rollouts. Naive PyTorch `model.generate()` without cross-turn KV-cache reuse took 19 minutes (`$1.51`) for one 8-path browser batch and tripped my `$3.00` stop-loss before step 1 finished backward. Moving rollouts onto vLLM with prefix caching and sleep/wake weight handoff on the same H100 cut each batch from 19 minutes to 39–68 seconds, over `15×` faster.

Every GPU switch still broke something in the container:

- `causal-conv1d` failed silently during image build and fell back to slow reference PyTorch `conv1d`.
- Moving from H100 to B200 broke `flashinfer` looking for `nvcc` until I forced `--attention-backend FLASH_ATTN`.
- Evaluating hybrid Mamba/GDN weights (`Qwen/Qwen3.8-27B`) on an 80 GiB GPU failed on vLLM's default `max_num_seqs=1024` until I capped it to `max(16, batch_size * 4)`.

**Build this:** Publish pre-verified RL base images per GPU family (H100, H200, B200) with matching CUDA, PyTorch, vLLM, `flash-attn`, and `causal-conv1d` binaries, plus a working template for co-located sleep/wake rollouts and fast LoRA weight sync.

### 3. Pass prompt caching through `fal.run/openrouter/router`

Multi-turn browser agents resend the same system instructions, tool schema, and growing page history on every turn, reaching 20K to 60K tokens by turn 15.

Through fal's OpenAI-compatible router, `claude-fable-5-2` cost `$0.259` per step (`$6.22` across 24 steps on three short L1 runs). On Anthropic's native API with `cache_control: {"type": "ephemeral"}`, the same model cost `$0.134` per step (`$19.77` across 148 steps on seven 21-step L2–L4 runs). That is 48% cheaper per step on runs nearly three times as long.

**Build this:** Forward provider prompt-cache controls through `fal.run/openrouter/router` (or support native Anthropic and Gemini wire formats under `FAL_KEY`) and return `cached_tokens` next to exact dollar `usage.cost` in every response. Without prefix caching, multi-turn agent evals burn credits 2–4× faster than calling providers directly.

### 4. Put hard dollar caps, live balance, and per-call spend in the API

Running 249 teacher episodes and six-model evals forced me to write my own local reservation ledger (`CostLedger`) with worst-case token bounds, pre-call journaling, and hard stop flags (`--max-budget-usd`, `--max-episode-usd`). One sweep still burned `$12.38` before I spotted a 154-character UI truncation bug that a 6-episode (`$1.50`) pilot would have caught. When credits ran low mid-sweep, in-flight episodes hit hard errors instead of draining cleanly.

**Build this:** Add three primitives across the router and Serverless:

1. A per-key or per-request spend ceiling (`X-Fal-Max-Budget-Usd`) that rejects new turns cleanly once hit.
2. A fast `GET /v1/account/balance` endpoint so harnesses can budget before launching a wave.
3. A `fal-cost-usd` response header on every call, reconciled to the per-window usage view from my [serving cost brief](/appendix/serving-cost/).

### 5. Fix long timeouts, key scopes, and zero-GPU checks across both products

The same three operational gaps showed up in both Matrix-Game WMA and my browser-agent RL runs:

- **Synchronous timeouts:** In Matrix-Game, the proxy timed out at 5m 03s while the cold runner kept booting until 11m 47s. In my browser-agent runs, a laptop sleep caused an `httpx.ReadTimeout` mid-collection (`$0.35` lost before resuming from a local checkpoint). Long boots and multi-turn rollouts need async job handles with polling and resume by default.
- **Key scopes:** In Matrix-Game, a submit-only key created a job, then returned `404` when reading status or results ([quick-start checks](/appendix/release-checks/)). Ship a documented `submit + read + cancel` preset for server-side harnesses.
- **Zero-GPU verification:** After every Modal job, my final check confirmed zero running containers. In Matrix-Game, closing the viewer did not prove the GPU stopped billing. Give `fal apps` and `fal jobs` one low-latency CLI and API check that guarantees active GPUs equal zero.

### 6. Co-locate CPU environment workers with GPUs, with forkable state and eval gates

Matrix-Game and a browser-agent benchmark look different on the surface. One streams video frames from a world model, and the other drives ten live Chrome apps. Underneath, both need the exact same environment contract: `reset(seed)`, `step(action)`, fast snapshot/fork, and an independent verifier.

In my RL runs, a 6-vertical dev sentinel caught an over-aggressive update (`lr=1.2e-5`, two updates per batch) that moved `lora_B` by ~23% and dropped `pass@4` from `83%` to `17%`, then rolled it back automatically. Tightening to strictly on-policy updates (`lr=2e-6`, `updates_per_batch=1`, `kl_beta=0.12`) shifted `lora_B` by `2.44%` across 248 layers and produced the winning checkpoint.

**Build this:** Let teams run lightweight CPU environment workers (Playwright browsers, robotics sims, or WMA world models) in the same region as their GPU rollout server, with copy-on-write fork support and a held-out eval gate that compares candidate checkpoints before promoting weights back to Serverless.

## What I would ship first

| Priority | Deliverable | Suggested owner | Acceptance check |
|---|---|---|---|
| 1. Ephemeral GPU jobs + volumes | `fal jobs run` billed per second, mounted persistent volumes for weights and caches, and auto-teardown on exit or dollar cap. | Compute + Serverless | Run a 6-minute SFT job and a 4-minute vLLM eval on warm cached weights. Verify zero active GPUs within 30s of exit and billed seconds matching runtime. |
| 2. Router prompt caching | Forward Anthropic and Gemini cache controls on `fal.run/openrouter/router` and return `cached_tokens` and `fal-cost-usd`. | Router / Model APIs | Run a 20-step agent episode on Claude through `FAL_KEY`. Verify per-step cost stays within 10% of the native cached API. |
| 3. Live budget and balance API | `GET /v1/account/balance`, `X-Fal-Max-Budget-Usd` cap, and `fal-cost-usd` response header. | Billing + API Platform | Run a parallel sweep with a `$5.00` cap. Verify in-flight calls settle cleanly and total spend stops at the cap plus one bounded turn. |
| 4. Verified RL container images | Pinned H100/H200/B200 images with matching PyTorch, vLLM sleep/wake, `flash-attn`, and `causal-conv1d`, plus a forkable env template. | Applied Inference + DX | Boot one H100 and one B200 job from the template. Complete one rollout, one LoRA update, and one held-out eval gate with zero kernel fallbacks or `nvcc` errors. |

The router already makes fal an easy place to collect teacher traces and compare open models through one key. Closing the gap between Serverless and Compute with per-second jobs, warm volumes, prompt caching, and hard spend caps is what turns evaluation credits into recurring GPU training spend on fal.
