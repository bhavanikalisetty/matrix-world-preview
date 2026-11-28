"""Private, read-only Matrix conditioning-loader experiment. See README.md."""

import errno
import gc
import hashlib
import subprocess
import sys
import threading
import time
from typing import ClassVar, Literal

import fal
from pydantic import BaseModel, Field

from fal_demos.video.wma.matrix_game import (
    DATA_DIR,
    UPSTREAM_SHA,
    WEIGHTS_SHA,
    MatrixGameApp,
)

CLIP_FILE = "models_clip_open-clip-xlm-roberta-large-vit-huge-14.pth"
VAE_FILE = "Wan2.1_VAE.pth"
# Hashes from the Git LFS object IDs at the pinned public model revision.
CHECKPOINTS = {
    CLIP_FILE: (
        4772359047,
        "628c9998b613391f193eb67ff68da9667d75f492911e4eb3decf23460a158c38",
    ),
    VAE_FILE: (
        507609880,
        "38071ab59bd94681c686fa51d75a1968f64e470262043be31f7a094e442fd981",
    ),
}


class Compare(BaseModel):
    order: Literal["stock_first", "candidate_first"] = "stock_first"
    scene: int = Field(default=4, ge=0, le=16)
    latent_positions: int = Field(default=3, ge=1, le=12)


def checkpoint_keys(path, prefixes, *, remove_prefix=""):
    """Read the original weights. mmap touches tensor data only when it is used."""
    import torch

    with path.open("rb") as file:
        use_mmap = file.read(4) == b"PK\x03\x04"
    try:
        state = torch.load(path, map_location="cpu", weights_only=True, mmap=use_mmap)
    except (OSError, RuntimeError) as exc:
        unsupported = getattr(exc, "errno", None) in {
            errno.ENODEV,
            errno.ENOSYS,
            errno.EOPNOTSUPP,
        }
        if not use_mmap or ("mmap" not in str(exc).lower() and not unsupported):
            raise
        use_mmap = False
        state = torch.load(path, map_location="cpu", weights_only=True)
    retained = {
        key.removeprefix(remove_prefix): value
        for key, value in state.items()
        if key.startswith(prefixes)
    }
    return retained, "mmap" if use_mmap else "read"


def load_candidate(weights, device):
    import torch
    from wan.vae.wanx_vae import WanxVAEWrapper
    from wan.vae.wanx_vae_src.clip import CLIPModel, clip_xlm_roberta_vit_h_14
    from wan.vae.wanx_vae_src.vae import WanVAE

    # Build the pinned CLIP config and normalization transforms on meta. Keep the
    # original visual tower, including the last block (encode_video slices it off).
    carrier, transforms = clip_xlm_roberta_vit_h_14(
        device="meta", return_transforms=True
    )
    del carrier.textual, carrier.log_scale
    visual, clip_io = checkpoint_keys(
        weights / CLIP_FILE, ("visual.",), remove_prefix="visual."
    )
    carrier.visual.load_state_dict(visual, strict=True, assign=True)
    del visual
    clip = CLIPModel.__new__(CLIPModel)
    super(CLIPModel, clip).__init__()
    clip.model, clip.transforms = carrier, transforms
    clip.eval().requires_grad_(False)

    # The public WanVAE constructor owns its mean and standard-deviation constants.
    # Keep them and both of its real encode paths. clear_cache counts decoder modules,
    # so preserve a parameter-free decoder module for that traversal.
    wan = WanVAE()
    wan.model.decoder = torch.nn.Identity()
    wan.model.conv2 = torch.nn.Identity()
    encoder, vae_io = checkpoint_keys(weights / VAE_FILE, ("encoder.", "conv1."))
    wan.model.load_state_dict(encoder, strict=True, assign=True)
    del encoder
    # The pinned wrapper casts WanVAE to FP16 first, then moves to CUDA BF16. The
    # order also affects the scale constants used by seed conditioning.
    wan = wan.to(torch.float16)
    wrapper = WanxVAEWrapper(wan, clip).to(device, torch.bfloat16)
    return wrapper, {"clip": clip_io, "vae": vae_io}


def make_seed(scene_path):
    import torch
    from PIL import Image, ImageOps
    from torchvision.transforms import v2

    with Image.open(scene_path) as image:
        image = ImageOps.fit(
            image.convert("RGB"), (640, 352), method=Image.Resampling.BICUBIC
        )
    tensor = v2.functional.pil_to_tensor(image).float().div(127.5).sub(1)
    return tensor[None, :, None].to("cuda", torch.bfloat16)


def features(wrapper, seed, positions):
    import torch

    with torch.inference_mode():
        clip = wrapper.clip.encode_video(seed).cpu()
        padding = seed.new_zeros((1, 3, 4 * (positions - 1), 352, 640))
        encoded = wrapper.encode(
            torch.cat((seed, padding), dim=2),
            device=seed.device,
            tiled=True,
            tile_size=[44, 80],
            tile_stride=[23, 38],
        ).cpu()
    return {"visual_tokens": clip, "vae_latents": encoded}


def host_rss_mib():
    with open("/proc/self/status") as status:
        for line in status:
            if line.startswith("VmRSS:"):
                return int(line.split()[1]) / 1024
    raise RuntimeError("Linux process RSS unavailable")


def measure_arm(name, weights, seed, positions):
    import torch
    from wan.vae.wanx_vae import get_wanx_vae_wrapper

    gc.collect()
    torch.cuda.empty_cache()
    torch.cuda.synchronize()
    torch.cuda.reset_peak_memory_stats()
    baseline = torch.cuda.memory_allocated()
    host_start = host_peak = host_rss_mib()
    stop = threading.Event()

    def sample_host():
        nonlocal host_peak
        while not stop.wait(0.05):
            host_peak = max(host_peak, host_rss_mib())

    sampler = threading.Thread(target=sample_host, daemon=True)
    sampler.start()
    try:
        start = time.perf_counter()
        if name == "stock":
            wrapper = get_wanx_vae_wrapper(str(weights), torch.float16)
            wrapper.requires_grad_(False)
            wrapper.eval()
            wrapper = wrapper.to(seed.device, torch.bfloat16)
            io_mode = {"clip": "stock", "vae": "stock"}
        else:
            wrapper, io_mode = load_candidate(weights, seed.device)
        torch.cuda.synchronize()
        seconds = time.perf_counter() - start
        host_peak = max(host_peak, host_rss_mib())
    finally:
        stop.set()
        sampler.join()
    metrics = {
        "load_seconds": round(seconds, 3),
        "gpu_resident_above_baseline_mib": round(
            (torch.cuda.memory_allocated() - baseline) / 2**20, 1
        ),
        "gpu_peak_allocated_above_baseline_mib": round(
            (torch.cuda.max_memory_allocated() - baseline) / 2**20, 1
        ),
        "gpu_peak_reserved_mib": round(torch.cuda.max_memory_reserved() / 2**20, 1),
        "host_rss_start_mib": round(host_start, 1),
        "host_rss_sampled_peak_mib": round(host_peak, 1),
        "clip_wrapper_parameters": sum(p.numel() for p in wrapper.clip.parameters()),
        "vae_wrapper_parameters": sum(p.numel() for p in wrapper.vae.parameters()),
        "checkpoint_read_mode": io_mode,
    }
    start = time.perf_counter()
    outputs = features(wrapper, seed, positions)
    torch.cuda.synchronize()
    metrics["first_features_seconds"] = round(time.perf_counter() - start, 3)
    del wrapper
    return outputs, metrics


def compare_outputs(a, b):
    import torch

    checks = {}
    for name, reference in a.items():
        candidate = b[name]
        if reference.shape != candidate.shape or reference.dtype != candidate.dtype:
            raise RuntimeError(f"{name} shape or dtype mismatch")
        diff = (reference.float() - candidate.float()).abs()
        finite = torch.isfinite(diff).all().item()
        checks[name] = {
            "shape": list(reference.shape),
            "dtype": str(reference.dtype),
            "bitwise_equal": torch.equal(
                reference.contiguous().view(torch.uint8),
                candidate.contiguous().view(torch.uint8),
            ),
            "finite": finite,
            "max_abs_error": diff.max().item() if finite else None,
            "mean_abs_error": diff.mean().item() if finite else None,
        }
    return checks


class VisionLoaderStudy(
    fal.App,
    python_version="3.12",
    min_concurrency=0,
    max_concurrency=1,
    max_multiplexing=1,
    keep_alive=30,
):
    machine_type = "GPU-H100"
    request_timeout = 900
    requirements: ClassVar[list[str]] = MatrixGameApp.requirements

    def setup(self):
        # Read the existing account's sample files; never clone or patch the cache.
        sys.dont_write_bytecode = True
        repo = DATA_DIR / f"Matrix-Game-{UPSTREAM_SHA}"
        head = subprocess.check_output(
            [
                "git",
                "-c",
                f"safe.directory={repo.resolve()}",
                "-C",
                str(repo),
                "rev-parse",
                "HEAD",
            ],
            text=True,
        ).strip()
        if head != UPSTREAM_SHA:
            raise RuntimeError(
                "Pinned Matrix code is missing from this account's /data cache"
            )
        self.code = repo / "Matrix-Game-2"
        sys.path.insert(0, str(self.code))
        self.weights = DATA_DIR / "weights"
        for name, (size, _) in CHECKPOINTS.items():
            if (self.weights / name).stat().st_size != size:
                raise RuntimeError(f"Unexpected checkpoint size for {name}")

    @fal.endpoint("/compare")
    def compare(self, request: Compare) -> dict:
        import torch

        # Import both implementations before timing either arm.
        from wan.vae.wanx_vae import get_wanx_vae_wrapper  # noqa: F401

        seed = make_seed(
            sorted((self.code / "demo_images/universal").iterdir())[request.scene]
        )
        order = (
            ["stock", "candidate"]
            if request.order == "stock_first"
            else ["candidate", "stock"]
        )
        outputs, metrics = {}, {}
        for name in order:
            outputs[name], metrics[name] = measure_arm(
                name, self.weights, seed, request.latent_positions
            )
        checks = compare_outputs(outputs["stock"], outputs["candidate"])
        # Hash after timing, so proving the pin doesn't prewarm either arm's file reads.
        for name, (_, expected_hash) in CHECKPOINTS.items():
            with (self.weights / name).open("rb") as file:
                if hashlib.file_digest(file, "sha256").hexdigest() != expected_hash:
                    raise RuntimeError(
                        f"Pinned checkpoint verification failed for {name}"
                    )
        return {
            "gpu": torch.cuda.get_device_name(),
            "torch": str(torch.__version__),
            "code_revision": UPSTREAM_SHA,
            "weights_revision": WEIGHTS_SHA,
            "verified_sha256": True,
            "order": order,
            "scene": request.scene,
            "latent_positions": request.latent_positions,
            "arms": metrics,
            "features": checks,
            "parity_passed": all(
                check["bitwise_equal"] and check["finite"] for check in checks.values()
            ),
        }
