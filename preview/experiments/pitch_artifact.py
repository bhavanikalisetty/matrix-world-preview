"""Inspect a camera pitch artifact in raw Matrix-Game RGB. Private study only."""

import base64
import hashlib
import io
from typing import ClassVar, Literal
from unittest.mock import patch

import fal
from pydantic import BaseModel, Field

from fal_demos.video.wma.matrix_game import (
    KEY_ORDER,
    Engine,
    MatrixGameApp,
    conditioning,
)


class PitchRun(BaseModel):
    scene: Literal[4, 6, 12] = 4
    mode: Literal["eager", "prefill", "upstream"] = "prefill"
    amplitude: float = Field(default=0.1, ge=-0.1, le=0.1)
    seed: int = Field(default=42, ge=0)
    start: int = Field(default=2, ge=0, le=24)
    hold: int = Field(default=12, ge=0, le=50)
    chunks: int = Field(default=24, ge=3, le=60)
    pulse_every: int = Field(default=1, ge=1, le=8)


def strip_height(rows):
    import numpy as np

    edges = np.flatnonzero(np.diff(np.r_[False, rows, False]))
    lengths = edges[1::2] - edges[::2]
    if not len(lengths):
        return (0, 0, 0, 0)
    i = lengths.argmax()
    return (
        int(lengths[i]),
        int(edges[2 * i]),
        int(lengths[0]) if rows[0] else 0,
        int(lengths[-1]) if rows[-1] else 0,
    )


def inspect_chunk(pixels):
    import numpy as np

    # Count contiguous rows where at least 95% of pixels have *all three* 8-bit channels <= 24.
    near_black = pixels.max(axis=3) <= 24
    row_dark = near_black.mean(axis=2)
    bands = [strip_height(row >= 0.95) for row in row_dark]
    looser = [strip_height(row >= 0.75)[0] for row in row_dark]
    peak = max(range(len(bands)), key=lambda i: bands[i][0])
    luma = np.einsum(
        "...c,c->...",
        pixels[-1],
        [0.2126, 0.7152, 0.0722],
        dtype=np.float32,
        casting="unsafe",
    )
    return {
        "frames": len(pixels),
        "sha256": hashlib.sha256(np.ascontiguousarray(pixels)).hexdigest(),
        "peak_rows": bands[peak][0],
        "peak_y": bands[peak][1],
        "peak_frame": peak,
        "top_rows": max(b[2] for b in bands),
        "bottom_rows": max(b[3] for b in bands),
        "rows75": max(looser),
        "dark_fraction": round(float(near_black.mean()), 4),
        "luma_profile": [
            round(float(x), 1) for x in luma.reshape(16, 22, 640).mean(axis=(1, 2))
        ],
    }


def thumbnail(pixels):
    from PIL import Image

    buf = io.BytesIO()
    Image.fromarray(pixels).resize((320, 176), Image.Resampling.LANCZOS).save(
        buf, "JPEG", quality=86
    )
    return base64.b64encode(buf.getvalue()).decode("ascii")


def pitch_keys(request, index):
    keys = dict.fromkeys(KEY_ORDER, False)
    if (
        request.start <= index < request.start + request.hold
        and (index - request.start) % request.pulse_every == 0
    ):
        key = "LOOK_UP" if request.amplitude > 0 else "LOOK_DOWN"
        keys[key] = abs(request.amplitude) / 0.1
    return keys


def upstream_run(engine, request, record):
    """Execute the pinned interactive pipeline; replace console input and file export only."""
    import pipeline.causal_inference as upstream

    torch = engine.torch
    world = engine.new_world(request.scene, mode="eager", noise_seed=request.seed)
    i = 0

    def read_keys(mode="universal"):
        keyboard, mouse = conditioning(pitch_keys(request, i))
        return {
            "keyboard": torch.tensor(keyboard, device=engine.device),
            "mouse": torch.tensor(mouse, device=engine.device),
        }

    def export(rgb, path, *args, **kwargs):
        nonlocal i
        if path.endswith("_current.mp4"):
            record(i, rgb)
            i += 1

    with (
        patch.object(upstream, "get_current_action", read_keys),
        patch.object(upstream, "process_video", export),
        patch("builtins.input", lambda *_: "n" if i >= request.chunks else "y"),
    ):
        engine.pipeline.inference(
            noise=world.noise,
            conditional_dict=world.conditions,
            output_folder="/tmp",
            name="pitch-study",
            mode="universal",
        )


class PitchStudy(
    fal.App,
    python_version="3.12",
    min_concurrency=0,
    max_concurrency=1,
    max_multiplexing=1,
    keep_alive=60,
):
    machine_type = "GPU-H100"
    startup_timeout = 1800
    request_timeout = 900
    requirements: ClassVar[list[str]] = MatrixGameApp.requirements
    local_python_modules: ClassVar[list[str]] = [
        "fal_demos.video.wma.matrix_game",
        "fal_demos.video.wma.matrix_conditioning",
        "fal_demos.video.wma.matrix_evaluation",
    ]

    def setup(self):
        self.engine = Engine()
        self.engine.load()

    @fal.endpoint("/inspect")
    def inspect(self, request: PitchRun) -> dict:
        if request.mode == "upstream" and request.chunks > 12:
            raise ValueError(
                "Upstream keeps every decoded float frame; limit this reference to 12 chunks."
            )
        rows = []
        images = {}
        worst = 0
        total = 0

        def record(index, pixels):
            nonlocal worst, total
            item = inspect_chunk(pixels)
            item["chunk"] = index
            item["first_frame"] = total
            total += len(pixels)
            item["pitch"] = conditioning(pitch_keys(request, index))[1][0]
            rows.append(item)
            if index in {
                0,
                request.start - 1,
                request.start + 2,
                request.start + 5,
                request.start + request.hold - 1,
                request.chunks - 1,
            }:
                images[str(index)] = thumbnail(pixels[-1])
            if item["peak_rows"] > worst:
                worst = item["peak_rows"]
                images["worst"] = thumbnail(pixels[item["peak_frame"]])

        with self.engine.torch.inference_mode():
            if request.mode == "upstream":
                upstream_run(self.engine, request, record)
            else:
                world = self.engine.new_world(
                    request.scene, mode=request.mode, noise_seed=request.seed
                )
                for i in range(request.chunks):
                    record(i, self.engine.step(world, pitch_keys(request, i)))
        return {
            "request": request.model_dump(),
            "total_frames": total,
            "metrics": rows,
            "images": images,
            "width": 640,
            "height": 352,
        }
