"""Operator-only GPU checks. The public browser gateway only exposes WMA signaling."""

import time


def quality_and_cadence(engine, scene, mode, key_names, chunks=6):
    """Repeat one world twice and compare a third run with a turn at chunk two."""
    import numpy as np

    torch = engine.torch

    def rollout(turn):
        with torch.inference_mode():
            # Every rollout resets the complete CUDA random stream before noise sampling.
            world = engine.new_world(scene, mode=mode, noise_seed=9472)
            samples, durations = [], []
            for i in range(chunks):
                controls = dict.fromkeys(key_names, False)
                controls["LOOK_RIGHT"] = turn and i >= 2
                start = time.perf_counter()
                pixels = engine.step(world, controls)
                durations.append(time.perf_counter() - start)
                # Sample a fixed grid across *each* frame. No user images leave the runner.
                samples.append(pixels[:, ::4, ::4, :].copy())
            return samples, durations

    def difference(a, b):
        return [
            round(float(np.abs(x.astype(np.int16) - y.astype(np.int16)).mean()), 4)
            for x, y in zip(a, b)
        ]

    torch.cuda.reset_peak_memory_stats()
    reference, times = rollout(False)
    repeat, _ = rollout(False)
    turned, _ = rollout(True)
    return {
        "gpu": torch.cuda.get_device_name(),
        "mode": mode,
        "scene": scene,
        "chunks": chunks,
        "frames": sum(len(block) for block in reference),
        "step_ms": [round(t * 1000, 2) for t in times],
        "generated_fps": round(sum(len(block) for block in reference) / sum(times), 2),
        "repeat_rgb_mae": difference(reference, repeat),
        "turn_rgb_mae": difference(reference, turned),
        "turn_begins_at_chunk": 2,
        "peak_allocated_mib": round(torch.cuda.max_memory_allocated() / 2**20, 1),
        "setup_ms": engine.stages,
    }
