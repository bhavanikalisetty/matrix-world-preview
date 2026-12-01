# Running RL with fal credits

Follow-up to my Matrix-Game Compute brief ([pilot brief](/appendix/replay-to-training/)). I ran a full browser-agent post-training loop for `Qwen/Qwen3.5-9B`: teacher rollouts, SFT, on-policy RL, and custom checkpoint evaluation across live headless-Chrome tasks.

**Main takeaway (fal vs Modal):** fal OpenRouter works well for hosted open-model rollouts ($0.03–$0.26/ep), but Modal beat fal on every custom GPU workload: short SFT and RL runs ($0.65–$6.81) and burst vLLM checkpoint evals ($0.46). Closing three gaps lets fal own the whole RL loop instead of handing training and custom serving to Modal.

## Cost and fit across the RL loop: fal vs Modal

| RL workload | fal today | Modal / native | Why it split |
|---|---|---|---|
| Hosted open-model inference (teacher rollouts and baselines) | fal OpenRouter ($0.026–$0.26/ep) | Kept on fal | One key across Qwen, DeepSeek, and GLM ($59.29 spent). Already fast and cheap. |
| Long multi-turn closed-model inference (20+ turns) | fal OpenRouter ($0.259/step on 8-step Claude) | Native API ($0.134/step on 21-step Claude) | 48% cheaper per step direct because ephemeral prompt caching passed through. |
| Custom checkpoint serving for evals (own 9B/27B weights) | Serverless ($4.50/hr H100; 5m 07s–11m 47s cold boot, 5m 03s cutoff, idle tail) | Modal vLLM job ($0.46–$0.79 per 24-task eval, ~4 min) | Warm persistent weight volume and instant shutdown to $0. No cold-boot timeout or idle billing tail. |
| Short SFT and on-policy RL jobs (6–65 min, 1× H100/B200) | Compute (manual hourly cluster) or stateless Serverless | Modal GPU job (~$0.65 SFT, $6.81 H100 RL, $6.69 B200 RL) | Per-second billing, mounted checkpoint and kernel volumes, auto-teardown on exit or dollar cap. |

## Main focus: three gaps that moved GPU jobs to Modal

### 01. Per-second GPU jobs between Serverless and Compute

RL post-training and checkpoint evaluation sit between fal's two GPU products. Serverless targets stateless serving, where my cold H100 boot took 5m 07s–11m 47s and timed out the proxy at 5m 03s ([cold-start data](/appendix/cold-starts/)). Compute targets manually provisioned, hourly billed clusters. My loop needed bursts of 4–70 minutes on one GPU, then instant shutdown to zero. On Modal, a persistent volume kept base weights and Triton kernels warm, bringing a full 24-task vLLM eval to $0.46.

**Build:** Ship a single-command `fal jobs run` (and Python SDK) primitive billed per second, backed by mounted persistent volumes and automatic teardown on exit or dollar cap.

### 02. Co-located rollout and training images

Naive PyTorch `model.generate()` without cross-turn KV-cache reuse took 19 minutes ($1.51) for one 8-path batch and hit my $3.00 stop-loss before step 1 finished backward. Moving rollouts onto vLLM with prefix caching and sleep/wake weight handoff on one H100 cut each batch to 39–68s (over 15× faster).

- `causal-conv1d` failed silently during image build and fell back to slow reference PyTorch conv1d.
- Moving H100 to B200 broke `flashinfer` looking for `nvcc` until I forced `--attention-backend FLASH_ATTN`.
- Hybrid Mamba/GDN weights (`Qwen/Qwen3.8-27B`) failed on default `max_num_seqs=1024` until capped to `max(16, batch_size * 4)`.

**Build:** Publish pre-verified RL base images per GPU family (H100, H200, B200) with matching CUDA, PyTorch, vLLM, `flash-attn`, and `causal-conv1d` binaries, plus a sleep/wake LoRA sync template.

### 03. Prompt caching through the OpenRouter gateway

Multi-turn agents resend the same system instructions, tool schema, and growing page state on every turn (20K–60K tokens by turn 15). Through fal's OpenAI-compatible router, Claude cost $0.259/step ($6.22 across 24 steps on short runs). On Anthropic's native API with ephemeral cache breakpoints, the same model cost $0.134/step ($19.77 across 148 steps on 21-step runs). That is 48% cheaper per step on episodes nearly three times as long.

**Build:** Forward provider cache controls through `fal.run/openrouter/router` (or expose native Anthropic and Gemini wire formats under `FAL_KEY`) and return `cached_tokens` next to exact dollar `usage.cost`.

## Supporting fixes: operational friction across runs

### 04. Hard spend caps and live balance in the API

Running 249 teacher episodes and multi-model router calls forced me to write a local reservation ledger with worst-case token bounds. One run still burned $12.38 before I spotted a 154-char UI truncation bug that a 6-episode ($1.50) pilot would have caught. When credits dropped near zero mid-sweep, in-flight runs failed hard instead of draining cleanly.

**Build:** Add `X-Fal-Max-Budget-Usd`, `GET /v1/account/balance`, and a `fal-cost-usd` response header tied to the [serving cost view](/appendix/serving-cost/).

### 05. Async timeouts, key scopes, and zero-GPU checks

The same three operational bugs appeared in both Matrix-Game WMA and my browser-agent runs: synchronous timeouts (5m 03s proxy cutoff during an 11m 47s boot; `httpx.ReadTimeout` on laptop sleep losing $0.35), submit-only keys returning 404 on status/result ([release checks](/appendix/release-checks/)), and no instant zero-GPU check after closing a session.

**Build:** Default long boots and rollouts to async polling with resume, ship a `submit + read + cancel` key preset, and add one low-latency zero-GPU check across `fal apps` and `fal jobs`.

### 06. Co-located CPU workers, forkable state, and eval gates

Both Matrix-Game (video world model) and my RL harness (ten live Chrome apps) need the same contract underneath: `reset(seed)`, `step(action)`, fast fork, and an independent verifier. During RL, a 6-vertical dev sentinel caught an over-aggressive step (`lr=1.2e-5`, ~23% weight shift, `pass@4` down 83% to 17%) and rolled it back. Strictly on-policy updates (`lr=2e-6`, 2.44% shift across 248 layers) produced the winning checkpoint.

**Build:** Co-locate lightweight CPU environment workers (Playwright, robotics sims, or WMA) beside GPU rollout servers with fork support and an eval gate before promoting weights to Serverless.

## What I would ship first

| # | Deliverable | Owner | Acceptance check |
|---:|---|---|---|
| 01 | Ephemeral GPU jobs and warm volumes | Compute + Serverless | Run a 6-min SFT job and 4-min vLLM checkpoint eval on cached weights. Verify zero GPUs within 30s of exit and billed seconds matching runtime. |
| 02 | Router prompt caching | Router / Model APIs | Run a 20-step Claude episode through `FAL_KEY`. Verify per-step cost stays within 10% of the native cached API. |
| 03 | Live budget and balance API | Billing + API Platform | Run a parallel sweep with a $5.00 cap. Verify in-flight calls settle cleanly and spend stops at the cap plus one bounded turn. |
| 04 | Verified RL base images | Applied Inference + DX | Boot one H100 and one B200 job from the template. Complete a rollout, LoRA update, and eval gate with zero kernel fallbacks or `nvcc` errors. |

## Supporting evidence: spend ledger and RL outcome

| Workload | Platform | Spend | Observed outcome |
|---|---|---:|---|
| Teacher rollouts (249 eps, 92 passes) | fal OpenRouter | $54.86 | `qwen3.8-max` ran $0.12–$0.26/ep after UI fixes; `deepseek-v4.1-flash` collected 11 passing L2 traces for $0.50. |
| Open-model baseline inference (60 eps, 3 models) | fal OpenRouter | $4.43 | DeepSeek ($0.71) and GLM ($0.80) ran $0.026–$0.038/ep across 24 tasks; Qwen-397B ran $2.92 across 12. |
| Closed-model baseline inference (12 eps, 3 models) | fal OpenRouter | $11.78 | Claude ran $0.259/step on 8-step runs via router vs $0.134/step on native cached 21-step runs. |
| Early probes and retries | fal OpenRouter | ~$9.00 | Schema, vision, and timeout checks before full sweeps (~$1.45 remaining). |
| Custom GPU jobs: SFT, RL, and vLLM evals | Modal H100 / B200 | ~$16.00 | 6-min SFT (~$0.65), H100 RL ($6.81), B200 RL ($6.69), 4-min checkpoint evals ($0.46–$0.79). |

RL result: on 24 unseen live-Chrome tasks across four tiers, `Qwen/Qwen3.5-9B` rose from 0/24 strict pass (base) to 2/24 (SFT) to 3/24 (100% on Frontier L1, 3.4× gated reward, 95% CI [+0.005, +0.243]) in round 1. Round 2 passed a sealed out-of-distribution L2 task, the only Qwen model tested (9B, 27B, or 397B) to pass L2 on that split.

The OpenRouter gateway already makes fal an easy place to run hosted teacher rollouts and open-model baselines through one key. Closing the gap between Serverless and Compute with per-second GPU jobs, warm volumes, prompt caching, and hard spend caps is how fal wins the training and custom checkpoint-serving spend back from Modal.
