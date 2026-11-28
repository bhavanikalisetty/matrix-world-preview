# Where fal competes for a world-model deployment

A developer choosing a video API can buy finished clips. A research lab can bring its own model and connect a live client to it. The map shows whose model runs and whether the platform returns a result or manages an ongoing session. [fal Model APIs and WMA](https://fal.ai/inference) · [fal Worlds](https://fal.ai/worlds)

The client can be a robot. In fal’s case study, Dream Labs co-founder Scott Reed describes testing WMA with Dream-1. At 640 × 360, sending camera frames and receiving the next action took 1.00 s over WMA and 1.55 s over HTTP on the same model and GPU. Dream Labs describes the model and its public API in its own launch post. [fal’s Dream Labs case study](https://fal.ai/case-studies/dream-labs) · [Dream Labs’ Dream-1 launch post](https://dreamlabs.ai/research/dream-1/)

My measurements cover Matrix-Game in a browser. The proposed position on the map adds failed-start recovery, release tests and session costs to fal’s live serving.

| What the team needs | What the public products offer | What to compare in a trial |
|---|---|---|
| Generate media from a catalog | Higgsfield documents image and video generation through its API. I found no public instructions for hosting a research lab’s private world model behind an interactive WebRTC session. Private enterprise offers remain unverified. [Higgsfield quick start](https://open.higgsfield.ai/quick-start) | Does the team need its own weights or would a catalog model do the job? |
| Run its own stack on GPUs | CoreWeave offers managed Kubernetes on bare-metal infrastructure. [CoreWeave Kubernetes Service](https://docs.coreweave.com/products/cks) It reported about $3.7B in total company revenue in Q3 2026. That figure covers the whole business. [CoreWeave quarterly results](https://investors.coreweave.com/news/news-details/2026/CoreWeave-Reports-Strong-Third-Quarter-2026-Results/) | Price equivalent capacity at the same load. Include who will build, operate and support the interactive service. |
| Serve its own weights | Modal offers autoscaling GPU inference and WebSocket endpoints. Baseten deploys model weights or containers and supports bidirectional WebSockets. These are credible alternatives for a team that wants control over its serving stack. [Modal inference](https://modal.com/products/inference) · [Modal web functions](https://modal.com/docs/guide/webhooks) · [Baseten deployments](https://www.baseten.co/products/dedicated-inference/) · [Baseten streaming](https://www.baseten.co/resources/changelog/websocket-support-for-real-time-model-streaming) | Deploy the same model and client. Count integration hours, time to restore a failed session and cost per playable minute. |
| Stream an interactive model to a browser | Daydream Scope has model plugins, WebRTC and a Runpod deployment guide. Daydream Cloud also advertises custom GPU deployments. fal WMA combines Serverless, managed WebRTC negotiation and TURN with optional Gallery distribution. [Scope](https://github.com/daydreamlive/scope) · [Daydream Cloud](https://cloud.daydream.live/) · [fal WMA](https://fal.ai/wma) · [fal SDK](https://fal-ai.github.io/fal/sdk/fal.wma.html) | Start both from zero. Try cancellation, a reconnect and a new model version. Compare the first visible turn, each platform’s costs and the engineering work the model team still owns. |

## What fal can own next

In my fal deployment I wrote the recovery flow, verified a faster image-conditioning path and joined playback to metered usage. Putting those three pieces in WMA and Serverless would give the next model team less to integrate and a defensible cost estimate. Optional distribution becomes relevant once players can reliably enter the world.

## What would change the buying decision?

Run a matched evaluation with the same weights, seed scenes, browser region, GPU class and arrival trace. Track the share of cold visits reaching a first turn, latency on warm visits, total spend per playable minute and engineering hours for the next model release. Then track whether a model team runs its next paid release on fal. This exercise measured fal only. Market share, competitive speed, conversion and retention still need buyer or deployment data.

The [capacity simulation](/appendix/serving-cost/) models how bursty demand changes startup delays and GPU cost. It makes no assumption about how many players will wait, convert or pay.
