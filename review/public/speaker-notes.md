# fal Serverless × WMA

Product recommendations · about ten minutes, plus discussion

## 1. fal Serverless × WMA

I wanted to know what a customer has to build after deploying a world model on fal. I deployed the stock Matrix-Game example, tested two cold starts, then measured browser latency and serving cost across 20 warm sessions. I also tried breaking the connection and pressing the controls faster than the model samples them.

The demo, browser timings and usage records come from my Matrix-Game deployment. [Live demo](https://world-preview-lab.vercel.app) · [Public implementation](https://github.com/bhavanikalisetty/matrix-world-preview)

## 2. Where fal can win

A developer buying an image or video from Higgsfield can use a catalog API. I couldn’t verify a public bring-your-own-checkpoint WebRTC hosting offer from its docs. A studio with private weights has a different shortlist. Modal and Baseten are credible inference platforms. Daydream Scope is the closest technical comparison I found for model plugins and interactive WebRTC. CoreWeave is the infrastructure-scale reference. I would compare the work a studio still owns, whether players can reach and control the world, and total serving cost at the same target experience. I measured fal only. [Product sources and comparison method](./briefs/market-position.md)

## 3. What I’d ship first

The first time I tried to play, my proxy gave up before the model was ready. Once I got in, I found work the image encoder was repeating. Once the session ended, I could see GPU usage, but I had to match it to browser playback to calculate cost per playable minute.

That’s the order I’d ship the fixes. Put cold-start recovery in the WMA client. Put the verified prefill adapter in the Matrix-Game example. Then give the Serverless owner a way to choose an idle policy against the customer’s actual arrival pattern.

## 4. The proxy timed out before the GPU was ready

On the slower stock boot, runner setup took 11 minutes 47 seconds. During that boot, my local proxy hit its upstream-header timeout at 5 minutes 3 seconds and exited. The clocks started at different events. Those measurements explain the failure without estimating the player’s total wait from their difference. On another cold boot, setup took 307 seconds.

I put a short readiness poll ahead of WebRTC negotiation. I gave each visit an expiring admission ticket. The player can see the wait, cancel and retry, and the UI only enables the controls when a real frame appears. Starting from zero runners, I cancelled during GPU setup, re-entered and saw the first marked frame after 117.46 seconds on that fresh attempt. My turn appeared about 1.24 seconds later. This change recovered the session; it did not make the model load faster.

I’d put this flow in the WMA reference client. There’s a second piece for support. A player reported that Moonlit lake had closed while they pressed the keys. That request returned HTTP 200 after 87.96 seconds, and I couldn’t tell why it ended. On a later replay I searched the browser’s support code in runner logs and found the terminal record: the world reached its 1,437-frame limit. Keep the component that observed an outcome on the record. If a tab disappears before reporting, leave its reason unknown.

For the first partner cohort, count unique intended visits that reach their first sampled turn. Include people who leave before a frame. Watch failed opens, time to diagnose and billing after disconnect. [Cold recovery](./benchmarks/cold-recovery.json) · [Session trace contract](./briefs/session-trace.md)

## 5. The first frame came 10 seconds sooner

The example processes the starting image and then a long sequence of zeros through the causal VAE. We checked the complete encoder state and reused the tail once it repeated. On three bundled scenes, all 20,275,200 conditioning values per scene matched the eager path. We chose prefill so that this work finishes before the visitor steers.

I tested ten matched pairs of new images on one ready H100. Each pair had the same image, noise seed and browser. The order alternated. The clock started at Enter and stopped when Chrome displayed the correct generated frame. Prefill started faster in all ten pairs. The medians were 16.703 and 6.889 seconds. All 20 visits also displayed a frame carrying a sampled control. Median display rate was 16.44 and 16.54 FPS, respectively. The marked turn still took about a second. That makes input response the next latency question.

The tempting alternative was to defer more preparation. In its own ten-pair trial, progressive conditioning shortened entry but added 175 ms to the median marked response and lowered displayed FPS. A shorter queue also had a cost. With three frames of lead, median key-down response improved from 1,134 to 875 ms, but the browser paused for over half a second about twelve times in a twelve-second visit. I kept prefill and twelve frames of lead. This result applies to this checkpoint on warm capacity. I would rerun the benchmark for every partner architecture. [Warm trial and alternatives](./evidence.md) · [Paired release data](./benchmarks/release-pairs.json)

For the inference team, I’d ship the exact optimization with its eager reference, a versioned compatibility check and a fallback. Recheck the conditioning tensor, first generated world, marked turn, frame gaps and memory on each supported revision. The method is specific to this encoder. A customer’s checkpoint earns its own comparison. [Inference release brief](./briefs/model-benchmark.md)

## 6. A warm GPU can cost less

The 20-visit release window produced 239.46 seconds of observed playback. The owner’s usage API billed 480 H100-seconds and 480 small CPU-seconds, $0.6144 together. Dividing by 3.99 minutes gives $0.154 per playable minute across both arms. These were deliberately short sessions on a ready GPU. Treat this as a benchmark observation. For a production estimate, use the app’s own arrivals and session lengths. Measure how many players reach a first turn in that same window.

The table asks a different question. Suppose the next player arrives three minutes after disconnect. A one-minute idle tail pays for one idle minute and another 307-second setup, about $0.46. Five minutes of keep-alive lets the second visitor reuse the GPU at three minutes, about $0.23. At a seven-minute gap both policies pay setup, and the shorter tail saves $0.30. The illustration excludes play and termination and holds the cold setup fixed. For a real cohort, include overlapping visits, failures and every billed lifecycle interval, with the price the customer actually pays.

Keep one player per runner until there is evidence to share. The app owns mutable generation state. On two separate A100s, two visitors each received the right scene and turn. The lighter loader freed 1,212 MiB on one tested image. Neither observation establishes safe concurrency on one GPU. Test isolation, player-level response and cost together before offering higher density. [Metered window](./benchmarks/cohort-cost.json) · [Capacity brief](./briefs/cohort-cost.md)

## 7. What else I’d change

I’d keep these items in the backlog while we ship the three fixes. If time is short, show the raw Moonlit frames and let the room pick one follow-up.

**Docs and examples.** A submit-only key created a job, but reading status and results returned 404. Submit, read and cancel scopes worked in the server-side gateway. Test the SDK versions together, distinguish leaving the viewer from ending the session, and show how to verify that the GPU count reaches zero. [Example release checks](./briefs/release-checks.md)

**Quality and capacity.** I left Moonlit lake still and the cabin broke apart by frame 165. Across 357 frames the optimized adapter and eager path returned identical RGB bytes. The first 141 also matched the upstream inference loop. The distortion started before encoding. Save this as a replay fixture. In a separate experiment, the trimmed loader used 1,212 MiB less on one image. Keep one player per GPU until two players pass isolation, steering latency, cadence and cost tests. [Raw frames](./benchmarks/moonlit-neutral-rgb.jpg) · [Measurements](./evidence.md)

**Partner distribution and credits.** fal already publishes customer stories such as Lemonpeel’s, hosts open-weight releases such as Krea’s, and offers optional Gallery distribution and enterprise co-selling. Give a consumer founder a playable referral link. Give a private model lab a buyer trial on approved inputs. Measure returning players and paid integrations respectively. Start with the existing regional Startup Program. Only test a match if cost blocks a qualified launch. I’d cap a 1:1 match at $500 of incremental cash-paid serving per team, $1,500 across three, with Finance approval and no double credit. Measure contribution and retained paid usage after expiry. [Partner offer, terms and sources](./briefs/partner-launch.md)

**Evaluation and training.** A support log tells us what happened once. To train a policy, the world must take a new action and return a new observation. Use approved assets, sampled actions, a reset and a reward the partner can validate. Run headless rollouts on separately budgeted fal Compute GPUs, then evaluate on held-out tasks. DeepMind’s SIMA 2 is a training precedent. Wayve’s GAIA-4 is an evaluation precedent. The demo tested serving and replay. A managed environment exporter and training launcher would be new work. [Training brief and research sources](./briefs/replay-to-training.md)

## 8. Manage the session from entry to exit

In the example, fal ran the model and connected the browser. I still had to build recovery, test what the image adapter did to the first frame and reconcile usage with playable time. Those are three tasks fal can take off the next studio’s plate. The business test is whether it takes fewer engineering days to ship a checkpoint and whether teams choose fal again for paid serving.

The traffic simulation uses 100 one-minute visits. With 75 three-minute gaps and 25 seven-minute gaps, a five-minute idle timer costs $43.34 in GPU time. A one-minute timer costs $53.36. Cold starts fall from 100 to 25. Switch to mostly seven-minute gaps and the cost advantage reverses. This models wait and cost. The trial must measure abandonment, retention and willingness to pay. [Adjust the traffic mix](https://world-preview-fieldnotes.vercel.app/appendix/serving-cost/#sim-title)


The decision for fal is whether to put this behavior in the WMA SDK so each developer can use it without writing a readiness poll and handling cancellation. One cold recovery on Matrix-Game proves the reference flow works. It gives us a reason to test the SDK change on another world model. We still need to measure how many more players get through setup and see their first turn.

WMA Engineering owns the reference client. Test the current and proposed clients on both models. Match cold-runner conditions, browser region, offered traffic and checkpoint revision within each comparison. Keep retries attached to the original visit. Before comparing results, agree on the smallest worthwhile improvement and limits for warm time to first frame and metered cost per playable minute. Size the trial against the baseline cold success rate.

Product counts everyone who tries to play. A visit succeeds when the browser displays a generated frame that used the player’s input. Compare that share across clients, report the count and uncertainty, and keep warm visits separate. Engineering follows cancellation through to seat release, the last charged GPU interval and the next successful admission. Count unreconciled visits and unknown terminal outcomes.

Roll out the default if both models show a meaningful gain within the latency and cost limits. If a client strands a seat or keeps a GPU active past the configured lifecycle, fix that path first. Keep the existing client available during rollout. Separately, Inference can release the Matrix-Game prefill with its parity checks, and Serverless can trial idle-policy estimates once it can reconcile usage with playback. A second checkpoint deployed without FDE help is a useful later measure of adoption.

[Implementation backlog](./agents.md) · [Experiment data](./evidence.md)

## 9. Appendix

Each experiment and proposal has a reading page. For engineering handoff, [agents.md](./agents.md) links the implementation briefs, source files, raw benchmarks and acceptance checks.
