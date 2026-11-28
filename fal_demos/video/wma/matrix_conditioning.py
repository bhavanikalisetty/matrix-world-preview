"""On-demand seed conditioning for the pinned Matrix-Game 2.0 VAE.

The stock encoder processes one image followed by four zero frames for each
subsequent latent position. This adapter preserves the causal convolution
history and projects only the positions the current world can consume.
"""

import time


def eager_latents(vae, seed, horizon):
    """Run the reference tiling, padding and normalization; return GPU latents."""
    import torch

    if horizon < 1:
        raise ValueError("horizon must be positive")
    with torch.no_grad():
        padding = torch.zeros_like(seed).repeat(1, 1, 4 * (horizon - 1), 1, 1)
        try:
            return vae.encode(
                torch.cat((seed, padding), dim=2),
                device=seed.device,
                tiled=True,
                tile_size=[44, 80],
                tile_stride=[23, 38],
            ).to(seed.device)
        finally:
            # Upstream leaves the final encoder feature maps on the model. An
            # independent image always starts from an empty history.
            vae.vae.model.clear_cache()


def _same_history(before, after):
    """The pinned encoder replaces cache entries; a snapshot retains the old tensors."""
    import torch

    return all(
        left is right
        or (left is not None and right is not None and torch.equal(left, right))
        for left, right in zip(before, after, strict=True)
    )


class ProgressiveConditioning:
    """Own one causal history per world. Call ensure before taking a temporal slice."""

    def __init__(self, vae, seed, horizon, *, check_fixed_point=True):
        if seed.shape != (1, 3, 1, 352, 640) or horizon < 1:
            raise ValueError("expected one 352 x 640 RGB seed and a positive horizon")
        wan = vae.vae
        self.model = wan.model
        if wan.upsampling_factor != 8 or tuple(self.model.conv1.kernel_size) != (
            1,
            1,
            1,
        ):
            raise ValueError(
                "the streaming adapter requires the pinned Wan VAE architecture"
            )
        if self.model.training:
            raise ValueError("the streaming adapter requires inference mode")
        if not hasattr(self.model, "_enc_conv_num"):
            self.model.clear_cache()
        self._history = [None] * self.model._enc_conv_num
        self._seed = seed
        self._zeros = seed.new_zeros((1, 3, 4, 352, 640))
        self._offset, self._gain = [
            value.to(seed).view(1, -1, 1, 1, 1) for value in wan.scale
        ]
        self.horizon = horizon
        self.ready = 0
        self.check_fixed_point = check_fixed_point
        self.fixed_point_at = None
        # Upstream's tile covers this entire image; every blend weight is one.
        self.conditioning = seed.new_empty((1, 4 + self.model.z_dim, horizon, 44, 80))
        self.conditioning[:, :4].zero_()
        self.conditioning[:, :4, :1].fill_(1)

    def ensure(self, stop):
        """Fill [0, stop). We can release all history once the zero-input state repeats."""
        import torch

        if not 0 <= stop <= self.horizon:
            raise ValueError("conditioning request exceeds the world horizon")
        if stop <= self.ready:
            return
        hidden = []
        first = self.ready
        with torch.no_grad():
            for index in range(first, stop):
                frames = self._seed if index == 0 else self._zeros
                # Checking every latent would synchronize the GPU unnecessarily.
                # Equality of the full causal state after an all-zero transition
                # proves repeated zero inputs have the same output from here on.
                check = self.check_fixed_point and index > 0 and index % 32 == 0
                previous = list(self._history) if check else None
                out = self.model.encoder(frames, feat_cache=self._history, feat_idx=[0])
                hidden.append(out)
                if previous is not None and _same_history(previous, self._history):
                    self.fixed_point_at = index
                    break
            # Temporal kernel 1 makes this projection local to each latent. The
            # benchmark checks numeric drift if cuDNN chooses a different kernel.
            means = self.model.conv1(torch.cat(hidden, dim=2)).chunk(2, dim=1)[0]
            normalized = (means - self._offset) * self._gain
            end = first + len(hidden)
            self.conditioning[:, 4:, first:end].copy_(normalized)
            if self.fixed_point_at is not None:
                self.conditioning[:, 4:, end:].copy_(normalized[:, :, -1:])
                end = self.horizon
            self.ready = end
            if self.ready == self.horizon:
                self._history = []
                self._zeros = self._seed = None


def benchmark_conditioning(vae, seed, horizon=360, block=3):
    """Compare each latent with the reference on an otherwise idle engine.

    Timings include device synchronization. Peak allocated memory covers live
    PyTorch tensors and temporary workspaces tracked by its CUDA allocator.
    This diagnostic runs the reference once and streams the same seed once;
    use repeated browser measurements for an entry or frame-pacing claim.
    """
    import torch

    if not 1 <= block <= horizon:
        raise ValueError("block must be between one and horizon")
    device = seed.device
    if device.type != "cuda":
        raise ValueError("the benchmark requires CUDA")

    def start_phase():
        torch.cuda.synchronize(device)
        torch.cuda.reset_peak_memory_stats(device)
        return time.perf_counter(), torch.cuda.memory_allocated(device)

    def read_phase(start):
        torch.cuda.synchronize(device)
        return {
            "seconds": round(time.perf_counter() - start[0], 4),
            "baseline_allocated_mib": round(start[1] / 2**20, 1),
            "peak_allocated_mib": round(
                torch.cuda.max_memory_allocated(device) / 2**20, 1
            ),
            "peak_above_baseline_mib": round(
                (torch.cuda.max_memory_allocated(device) - start[1]) / 2**20, 1
            ),
            "peak_reserved_mib": round(
                torch.cuda.max_memory_reserved(device) / 2**20, 1
            ),
        }

    eager_start = start_phase()
    reference = eager_latents(vae, seed, horizon)
    eager = read_phase(eager_start)
    # Offload only after timing. Keep reference output out of the candidate's peak.
    reference = reference.cpu()
    stream_start = start_phase()
    stream = ProgressiveConditioning(vae, seed, horizon)
    stream.ensure(block)
    prefix = read_phase(stream_start)
    for start in range(block, horizon, block):
        stream.ensure(min(start + block, horizon))
    full = read_phase(stream_start)

    candidate = stream.conditioning[:, 4:].cpu()
    denominator = reference.numel()
    max_error = 0.0
    sum_error = 0.0
    outside = 0
    first_middle_last = {}
    positions = {
        0: "first",
        ((horizon // 2) // block) * block: "middle",
        ((horizon - 1) // block) * block: "last",
    }
    # Avoid allocating large FP32 copies of the entire horizon during reporting.
    for start in range(0, horizon, block):
        stop = min(start + block, horizon)
        expected = reference[:, :, start:stop].float()
        actual = candidate[:, :, start:stop].float()
        error = (expected - actual).abs()
        block_max = error.max().item()
        max_error = max(max_error, block_max)
        sum_error += error.sum().item()
        # Two BF16 machine epsilons at unit magnitude; absolute slack near zero.
        close = torch.isclose(expected, actual, atol=0.016, rtol=0.016)
        outside += int((~close).sum().item())
        if start in positions:
            first_middle_last[positions[start]] = {
                "start_latent": start,
                "max_abs_error": block_max,
            }
    return {
        "gpu": torch.cuda.get_device_name(device),
        "torch": str(torch.__version__),
        "dtype": str(seed.dtype),
        "horizon": horizon,
        "block": block,
        "eager_full": eager,
        "progressive_first_block": prefix,
        "progressive_full": full,
        "fixed_point_at_latent": stream.fixed_point_at,
        "max_abs_error": max_error,
        "mean_abs_error": sum_error / denominator,
        "outside_tolerance": outside,
        "elements": denominator,
        "atol": 0.016,
        "rtol": 0.016,
        "passed": outside == 0,
        "blocks": first_middle_last,
    }
