"""CPU checks for cache ownership, latents on demand, and verified zero tails."""

import unittest
from types import SimpleNamespace

try:
    import torch
except ImportError:
    torch = None

from fal_demos.video.wma.matrix_conditioning import (
    ProgressiveConditioning,
    eager_latents,
)


class ReferenceEncoder:
    """Small causal recurrence with upstream's replace-on-write cache contract."""

    def __init__(self):
        self.kernel_size = (1, 1, 1)
        self.conv1 = self
        self.z_dim = 1
        self.training = False
        self._enc_conv_num = 2
        self.calls = 0

    def encoder(self, frames, feat_cache, feat_idx):
        self.calls += 1
        now = frames[:, :1, :1, ::8, ::8]
        last, previous = feat_cache
        feat_cache[:] = [now.clone(), last]
        return (
            now
            + (last if last is not None else 0)
            + (previous if previous is not None else 0)
        )

    def __call__(self, hidden):
        return torch.cat((hidden, torch.zeros_like(hidden)), dim=1)

    def clear_cache(self):
        pass


class ReferenceWrapper:
    def __init__(self):
        self.vae = SimpleNamespace(
            model=ReferenceEncoder(),
            upsampling_factor=8,
            scale=[torch.tensor([0.2]), torch.tensor([0.8])],
        )

    def encode(self, video, **options):
        assert options["tiled"] and options["tile_size"] == [44, 80]
        history = [None, None]
        frames = [video[:, :, :1], *video[:, :, 1:].split(4, dim=2)]
        features = [self.vae.model.encoder(group, history, [0]) for group in frames]
        return (torch.cat(features, dim=2) - self.vae.scale[0]) * self.vae.scale[1]


@unittest.skipUnless(torch, "PyTorch is required")
class TestConditioning(unittest.TestCase):
    def setUp(self):
        self.vae = ReferenceWrapper()
        self.seed = torch.ones((1, 3, 1, 352, 640))

    def test_prefix_matches_reference_and_can_resume(self):
        reference = eager_latents(self.vae, self.seed, 6)
        candidate = ProgressiveConditioning(self.vae, self.seed, 6)
        candidate.ensure(3)
        self.assertEqual(candidate.ready, 3)
        torch.testing.assert_close(
            candidate.conditioning[:, 4:, :3], reference[:, :, :3]
        )
        self.assertTrue(candidate.conditioning[:, :4, 0].eq(1).all().item())
        self.assertTrue(candidate.conditioning[:, :4, 1:].eq(0).all().item())
        candidate.ensure(3)
        candidate.ensure(6)
        torch.testing.assert_close(candidate.conditioning[:, 4:], reference)

    def test_worlds_keep_private_history_when_interleaved(self):
        first = ProgressiveConditioning(self.vae, self.seed, 6)
        second = ProgressiveConditioning(self.vae, -self.seed, 6)
        first.ensure(2)
        second.ensure(1)
        first.ensure(6)
        second.ensure(6)
        torch.testing.assert_close(
            first.conditioning[:, 4:], eager_latents(self.vae, self.seed, 6)
        )
        torch.testing.assert_close(
            second.conditioning[:, 4:], eager_latents(self.vae, -self.seed, 6)
        )

    def test_stationary_state_fills_tail_only_after_exact_check(self):
        candidate = ProgressiveConditioning(self.vae, self.seed, 70)
        candidate.ensure(3)
        self.assertIsNone(candidate.fixed_point_at)
        for stop in range(6, 70, 3):
            candidate.ensure(stop)
        self.assertEqual(candidate.ready, 70)
        self.assertEqual(candidate.fixed_point_at, 32)
        self.assertEqual(self.vae.vae.model.calls, 33)
        full = ProgressiveConditioning(self.vae, self.seed, 70, check_fixed_point=False)
        full.ensure(70)
        torch.testing.assert_close(
            candidate.conditioning, full.conditioning, rtol=0, atol=0
        )
        with self.assertRaises(ValueError):
            full.ensure(71)
        with self.assertRaises(ValueError):
            ProgressiveConditioning(self.vae, self.seed[..., :-1], 70)

    def test_equal_pixels_cannot_hide_a_changing_history(self):
        # Return the same latent at every step while one hidden variable alternates.
        # A shortcut based only on matching consecutive output frames would be wrong.
        def periodic(frames, feat_cache, feat_idx):
            last = feat_cache[0]
            feat_cache[0] = frames.new_zeros(1) if last is None else 1 - last
            return frames[:, :1, :1, ::8, ::8] * 0

        self.vae.vae.model.encoder = periodic
        candidate = ProgressiveConditioning(self.vae, self.seed, 70)
        for stop in range(1, 71):
            candidate.ensure(stop)
        self.assertIsNone(candidate.fixed_point_at)
        self.assertEqual(candidate.ready, 70)


if __name__ == "__main__":
    unittest.main()
