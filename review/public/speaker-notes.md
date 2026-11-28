# The first playable frame

Speaker notes for a 20-minute product review with the fal team. Allow about 15 minutes for slides 1–9. Use the handoff slide for discussion. The measurements below come from stock Matrix-Game 2.0 unless a slide explicitly names another revision.

## The first playable frame · 1 minute

I wanted to know what happens to the first person who clicks Connect. They want to enter a world and turn. They do not know what a runner is. I deployed a private Matrix-Game example and opened it from one browser, including a forced-relay connection.

Point to the pink admission ticket. The 3.017 seconds came from a real warm session. The same session reached the SDK's live state at 2.170 seconds. Keep the distinction in mind when we review the first cold visit.

## The proxy timed out during setup · 2 minutes

The dashboard already gave me useful information. I could see pending, setup and ready, runner logs, active requests and the bill. On the first boot, pending took 5.66 seconds and setup took 306.88. The first playground attempt ended in a timeout. I tried again after setup and video played.

On a separate boot, setup took 11 minutes 47 seconds. The weight fetch reported seven seconds. The local Express proxy timed out waiting for upstream headers about five minutes after Connect. That process exited. A fresh attempt on the ready runner played video. These runs use separate starts and clocks. The second boot does not establish how long a typical H100 needs.

I would first fix the local example's timeout handling. Then I would let the SDK report a safe phase when the control plane knows it, with an attempt ID a support engineer can follow. A canceled attempt should not start another peer later.

## Where did setup time go? · 1 minute

A separate instrumented revision recorded five sequential application spans on one new H100. The image encoder and CLIP took 50.73 seconds, imports and configuration 43.58, generator and decoder 40.77, warm-up 22.89, and artifact resolution 3.63. These 161.60 seconds exclude platform bootstrap and the queue. The test synchronized model transfer before stopping the loader timer. On a second H100 runner with revised warm-up, imports and config took 21.05 seconds, generator and decoder 29.18, and image encoder and CLIP 16.03. That is substantial run-to-run variation. These spans do not explain all the time in the earlier stock cold boots or isolate the effect of one edit. I would put spans like these behind a sampled SDK hook.

## SDK live came before playback · 1 minute

In the default-ICE run, SDK live and first display differed by 447 ms. In the relay-only run they differed by 847 ms. Two working sessions also timed out on the runner network-info probe. I would return usable browser diagnostics even when one probe is late.

A generated frame and a presented frame are different measurements. The second warm run delivered 307 callbacks in 20.4 seconds and one gap reached 425 ms. A browser gap alone cannot identify GPU contention, network jitter, decode delay or a background tab. Compare presentation gaps with chunk, queue and WebRTC stats. Identify each browser's visibility state.

Someone steering cares about when the view changes. Sample an input sequence at the model step and correlate the generated chunk with a frame the browser presents. Then run a fixed-seed turn and a no-turn control to check actual visual motion. A reset acknowledgement alone proves the control channel works.

## Trace a playable session · 2 minutes

Let one intended open own one opaque ID. Keep first deploy, fresh runner with persisted files and warm reuse as separate conditions. Capture the runner revision, phase transitions and first browser frame. Each component uses its own monotonic clock. An ID joins events without subtracting clocks on different machines.

Expose a short, understandable state and recovery button to the visitor. Give the operator the detailed trace. If someone says “It ended when I pressed a key,” open the request detail. Our original visit ended with HTTP 200 after 88 seconds. We could establish the reason in a replay. A support code that joins both ends lets the team answer that question on the first visit. A known busy slot and unknown capacity wait should look different. A fresh retry after failure gets new signaling and can share the original intent ID. The numerator for activation requires the chosen frame and a verified control. Count each intended open once and include people who left in the denominator.

## Price the next visitor · 2 minutes

Use the selector. At 30 seconds, both idle policies preserve the runner and incur the same modeled charge. At 3 minutes, a 60-second tail gives up the runner. A 300-second tail waits another 120 seconds, which costs $0.15 at the tested rate. A fresh boot at our first measured setup duration costs about $0.38. At 7 minutes both policies require a fresh boot, so the long tail adds $0.30.

These estimates assume exactly two sessions, one runner, no scheduler or termination charge in this interval and the same boot duration every time. We need actual idle and setup charges and real interarrival times for a customer forecast. One H100 at the observed price costs $4.50 per hour. Warming one GPU for an entire 75-minute meeting would cost $5.625 before preflight and drain.

I would add a keep-alive replay to the existing Serverless Usage view. Show successful playable minutes, failed opens and setup, active and shared idle cost in the selected observation window. An owner's compute bill and a Marketplace session estimate answer different questions. Reconcile the total against metered app usage.

The 20 measured visits produced 3.99 minutes of observed play and $0.6144 in posted GPU and admission charges. That comes to $0.154 per observed playable minute for this test. Ask what a good minute costs on the customer’s own stack at their expected occupancy.

## Reuse the stable encoder state · 2 minutes

An uncached image in the stock example feeds the VAE one seed and 1,436 blank frames. The first generation step consumes three causal latent positions. The upstream VAE processes the first input frame followed by groups of four. A nine-frame prefix covers that first step. A naïve series of separate encode calls clears the cache between chunks. A valid incremental implementation must retain the encoder's temporal state.

The candidate used a causal prefix and tested the zero-input state before reusing its tail. Across two observed scenes, the eager seed stage took 10.82 to 10.88 seconds and the first progressive block 66 to 67 milliseconds. All three full comparisons matched every one of the 20,275,200 reference latent values per scene. The zero-input state stopped changing by latent 32 in each scene. The full progressive pass took 0.9219 to 0.9225 seconds. The allocated peak dropped from 14,927.6 to 9,597.3 MiB. The CUDA allocator still reserved 16,872 MiB. That distinction matters before anyone proposes more concurrent sessions. Time seed preparation, first generated chunk and browser presentation separately. Check early, middle and final latents under a fixed dtype and seed. Track peak allocated and reserved device memory and process-level GPU memory where available. For the final default, the adapter computes the full optimized conditioning before play. The next slide shows its impact on a new photo.

The stock engine allocates mutable KV and input caches on the shared pipeline. Keep one active session per runner. To test two later, isolate mutable state, interleave distinct scenes and action scripts, and compare each with its own single-session reference. Include input lag, freezes, cleanup, VRAM and cost per playable minute. Extra GPUs help when users overlap and one GPU already meets the single-session target. Model parallelism adds communication to that loop. Consider it only after profiling a memory or compute limit a single GPU cannot meet.

## The first frame in 6.9 seconds · 2 minutes

The release uses prefill. It prepares full conditioning before playback and reuses the verified constant tail. In ten new matched pairs on a warm H100, median time from Enter to first correct frame fell from 16.703 to 6.889 seconds, a 58.76% reduction. All 20 visits activated. Median keypress to the displayed input marker was 1,096.5ms eager and 1,086.2ms prefill. Displayed FPS was 16.44 and 16.54. A visitor still waits around a second for steering to reach the screen. Median longest frame gap went from 383.35 to 391.60ms. These sample sizes support choosing a demo default. A customer launch needs a larger cohort and regional clients.

We chose prefill after an earlier progressive experiment. In that separate ten-pair study, pushing more conditioning into play cut median first frame from 18.780 to 7.959 seconds but delayed the first input marker from 1,015 to 1,190ms and lowered displayed FPS from 16.55 to 15.49. Each experiment gets its own eager control. The two eager medians differ. Comparing progressive directly against the later prefill arm would mix runs.

A controlled browser fixture also showed an avoidable two-second wait before the first readiness check. The app now checks immediately and retries transient failures under the same attempt. A live occupancy test gave the second visitor a busy response and left the first world intact. One session still owns the pipeline's mutable KV state.

The separate matched engine test used the same checkpoint, seed and action script on both GPUs. Across six chunks and 69 frames, the H100 generated 15.78 FPS at $0.00125 per second. The A100-40GB generated 11.13 FPS at $0.00111 per second. That implies about $0.079 and $0.100 per 1,000 generated frames during active steps. Neither figure includes idle, setup or delivery. This is why I would start the interactive pilot on one H100, then measure actual billed cost per playable minute.

On both devices, two neutral rollouts produced identical sampled pixels across six chunks. A scripted turn first changed the output at the chunk where the action was injected. On H100, the mean absolute pixel difference at that chunk was 30.05 on a 0–255 scale. This shows the control affected generated output. A human still needs to judge whether the turn feels right.

I kept a 12-frame queue. Three frames brought the median turn down to 875ms in a small paired test, but playback fell to 12.18 FPS and paused for over half a second about twelve times in twelve seconds. Six frames also hurt cadence. If steering comes up in discovery, ask what delay Daniel can tolerate and which visible stutters people abandon. [Queue experiments](evidence.md#queue-depth-and-input-delay)

## Test the path in the docs · 2 minutes

Four release checks would have shortened this exercise.

1. Publish the Python/JavaScript pair that passed real playback. The November 27 stable package exported the WMA API during a clean import. Our live tests used the documented alpha pin, so an import alone cannot justify changing the recommendation.
2. A scoped submit-only credential created the job, then status and result both returned 404. The API preset worked. Server-side submit, read and cancel scopes completed the queue workflow. Document these operations as one tested integration. Keep the owner credential out of browser JavaScript.
3. Exercise the documented proxy against a delayed streaming upstream. Make sure a timeout cannot terminate the process. Then test actual cold and warm WebRTC sessions, cancellation and forced TURN.
4. The stock example already had a minimum of zero. Disconnect still left our runner idle with a countdown. Show when billing ends and how to verify the per-runner terminal state and GPU count. Document that leaving the immersive viewer can keep a session open.

The smallest outcome measure is clean install to first actual video frame. Track failed opens per newly deployed app and developer time to diagnose a failure.

## Engineering briefs · 5 minutes

Start with one failed open in the SDK and runner traces, then turn it into the smallest useful vertical slice. The four Markdown briefs include evidence, ownership suggestions, invariants, tests and rollout checks for engineers and coding agents.

Ask which team owns the span between “runner ready” and “first playable frame.” Ask what two signals they already emit that could deliver the first version. For a pilot, agree on a private checkpoint, representative images and actions, target markets, invite pattern, cost ceiling and what a successful turn looks like. The next commercial signal is how quickly the same team deploys a second checkpoint.

[Run conditions and sources](evidence.md)

## If someone asks about steering or black frames

“First displayed frame” starts when the visitor clicks Enter. “Input to display” starts when the browser sends a control after the world opens. Both end at browser presentation. Trace the first one when a visitor abandons startup. Trace the second when walking or turning feels delayed.

In the demo, hold W or the right arrow. Use **Look up and down** to reproduce the checkpoint’s vertical camera behavior. For a black sky, show the matched raw GPU output before investigating the video connection. The original upstream code reproduced our Pine heath output pixel for pixel across 141 frames. A healthy frame rate can deliver a broken scene.

For a question about instrumentation cost, open the frame-marking section of the evidence file. The runner writes the ID after inference. Browser pixel readback costs more. The released browser checks the first frame and looks for pending controls, then stops reading pixels between inputs.
