# Test one headless training environment on fal Compute

Suggested owners are Applied Inference, Compute and one customer research lead. Start with a replay fixture and an offline comparison. Agree on a separate budget before training. The Matrix-Game pilot tested serving and fixed actions. It did not run RL training or demonstrate a policy improvement.

**Follow-up:** After this case study, I used the remaining fal credits to run a real browser-agent SFT and on-policy RL loop. [Read the RL field notes](/rl/).

## What a model team could do on fal

Let the team save a consented WMA session as an eval. On each release, replay the same starting image and actions and compare the results. To train an agent, load that scene in a runnable copy of the world model on fal Compute. The agent can take different actions and learn from an outcome the team can score. The same scenes can serve as regression tests and training tasks. Track how many serving teams return to run evals or paid training on Compute.

## Choose the next test from a failed run

Start with a failure the team has seen. In Moonlit lake, frames kept arriving while the stationary cabin lost its shape. A frame-rate monitor would miss it. Keep the starting image, seed and action history with the team’s permission. Have the team mark the first frame where the cabin breaks up and decide how long it needs to stay recognizable. Compare the current and candidate releases on that case, then on a second image held out of tuning. [Scene evidence](/appendix/scene-quality/)

In a robot simulation, log which action the runner accepted at each step. Reject commands outside the lab’s allowed range. End an episode at its step limit or when the task finishes and record the reason. A model can obey every action limit and still miss the grasp. Score those outcomes separately so the team knows which behavior to investigate next.

## Pick one task

Ask the partner for a task, allowed actions, horizon, trusted evaluation set and a policy baseline. One possible game task is orienting toward a marked landmark from a known starting state. Have the team label task success on examples before choosing a reward. Decline environments where the camera can make the target disappear and accidentally earn a high reward. Check held-out images for this case.

## From a visit to an environment

1. Keep operational traces small and content-free. For research capture, require a separate opt-in, approved rights, customer-scoped storage, retention and deletion. A support code by itself grants no access to assets. Start with bundled fixtures.
2. Export a portable scenario manifest with schema version, checkpoint and runtime digests, approved asset reference, seed, sampled actions with generation/chunk indices, reset events and termination cause. Include timing and hardware for reproducibility. A seed alone cannot ensure exact replay across GPU types or runtime versions. Record observed tolerance separately from the expectations.
3. Build a headless `reset(seed, options)` and `step(action)` adapter around the customer’s transition model. Each step returns observation, reward, terminated, truncated and info. Distinguish a reached objective from the world hitting its frame cap. A recorded sequence can reproduce one path. Taking a new action requires running the environment. Have the partner own the reward and observation/action schema. [Gymnasium environment API](https://gymnasium.farama.org/api/env/)
4. Replay held-out neutral and scripted actions before any training. Check repeatability, action influence, visual drift, reset isolation, terminal behavior and reward agreement with human judgments. Exact RGB comparison is appropriate only for a pinned identical runtime that demonstrates deterministic output. On other runtimes use partner-approved tolerances and qualitative review.
5. Run bounded, parallel headless rollouts and a baseline policy update on dedicated fal Compute capacity. Keep training credentials, GPUs and quotas separate from the player fleet. Record run ID, environment version, policy digest, episode count, cost, checkpoints and the held-out evaluation. Set a hard budget, checkpoint on interruption, and release the instance at completion. fal Compute supplies manually provisioned, hourly billed training GPUs. The managed launcher and workflow would be new. [Compute documentation](https://fal.ai/docs/documentation/compute)
6. Compare the candidate and the baseline on untouched scenes with the same task and budget. Ask a human to review reward exploits and transfer to the partner’s trusted evaluator. If accepted, publish a private policy revision with a rollback pointer and run a small WMA canary. Customers can export the manifest and checkpoints.

## Fund, hold or stop

Fund one capped run only when one partner supplies the task and lawful fixtures, signs off on reproducible resets, approves a reward that agrees with human labels, and commits a budget. Agree on an improvement threshold and a cost-per-success ceiling before training. Report confidence or uncertainty across seeds. Stop if reward gains disappear on held-out tasks, the fidelity of the simulator is inadequate, or serving capacity is affected. The product bet is repeat evaluation and training spend from teams that already serve on fal.

## External precedents

Google DeepMind showed SIMA 2 improving within a Genie 3 environment, an example of using a world to train agent behavior. Wayve describes GAIA-4 with its driving policy in the loop for evaluation. These examples motivate a test with a customer task and independent scoring. Neither establishes that an arbitrary video model makes a trustworthy simulator. [SIMA 2](https://deepmind.google/blog/sima-2-an-agent-that-plays-reasons-and-learns-with-you-in-virtual-3d-worlds/) · [Wayve GAIA-4](https://wayve.ai/thinking/gaia-4/)
