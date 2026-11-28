"""Matrix-Game 2.0 on fal WMA: a keyboard-controlled world model over WebRTC.

The app loads Skywork's Matrix-Game 2.0 (MIT license), starts from a bundled
scene or a private image, and streams generated video to the browser. The browser reports
held and tapped commands (move and look). The app turns them into the model's
keyboard and mouse conditioning for each generated chunk.
"""

import asyncio
import base64
import binascii
import concurrent.futures
import io
import json
import logging
import math
import os
import secrets
import shutil
import subprocess
import tempfile
import threading
import time
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Any, ClassVar, Literal

import fal
import fal.wma
from fal.wma.profile import CommandErrors, CommandState, CommandWorld, SerialAction
from pydantic import BaseModel, Field

from fal_demos.video.wma.matrix_conditioning import (
    ProgressiveConditioning,
    benchmark_conditioning,
    eager_latents,
)
from fal_demos.video.wma.matrix_evaluation import quality_and_cadence

logger = logging.getLogger("matrix-game")

# Upstream code (MIT) and weights (MIT), both pinned.
UPSTREAM_URL = "https://github.com/SkyworkAI/Matrix-Game"
UPSTREAM_SHA = "c7a88bfc039cd97695082484986e95b962390676"
WEIGHTS_REPO = "Skywork/Matrix-Game-2.0"
WEIGHTS_SHA = "08c42d1a99e57e79df60a964bb815618cdf460f8"
DATA_DIR = Path("/data/matrix-game-2")

WIDTH, HEIGHT = 640, 352
FPS = 25  # Playback pace of the output video.
LATENT_PER_CHUNK = 3  # Upstream "num_frame_per_block".
FRAMES_PER_CHUNK = 12  # 3 latents decode to 12 frames (9 for the first chunk).
MAX_LATENT_FRAMES = 360  # Upstream default. About 1437 frames per world.
SCENE_COUNT = 17  # Images in demo_images/universal at the pinned commit.
DEFAULT_MODE = "prefill"
WORLD_FRAME_LIMIT = (MAX_LATENT_FRAMES // LATENT_PER_CHUNK) * FRAMES_PER_CHUNK - 3
CAMERA_STEP = 0.1  # Upstream mouse value for one camera step.

COMMANDS = (
    "forward",
    "back",
    "left",
    "right",
    "look_up",
    "look_down",
    "look_left",
    "look_right",
)
CONFLICTS = (
    ("forward", "back"),
    ("left", "right"),
    ("look_up", "look_down"),
    ("look_left", "look_right"),
)
BaseCommands = fal.wma.commands_message(
    "Commands", commands=COMMANDS, conflict_groups=CONFLICTS
)


class Commands(BaseCommands):
    seq: int = Field(default=0, ge=0, le=65535)


class Setup(BaseModel):
    """Choose an image once, immediately after the control channel opens."""

    type: Literal["setup"] = "setup"
    scene: int = Field(default=0, ge=0, lt=SCENE_COUNT)
    image: str | None = Field(default=None, max_length=49152)
    debug: bool = False
    mode: Literal["eager", "progressive", "prefill"] = DEFAULT_MODE
    lead: Literal[3, 6, 12] = FRAMES_PER_CHUNK
    noiseSeed: int | None = Field(default=None, ge=0, le=2147483647)


class Configured(BaseModel):
    type: Literal["configured"] = "configured"
    scene: int
    generation: int


class Trace(BaseModel):
    type: Literal["trace"] = "trace"
    stage: str
    ms: float
    generation: int
    sequence: int | None = None
    gpu_mib: float | None = None


class SessionReference(BaseModel):
    type: Literal["session_reference"] = "session_reference"
    support_code: str


class WorldProgress(BaseModel):
    type: Literal["world_progress"] = "world_progress"
    generation: int
    generated: int
    limit: int = WORLD_FRAME_LIMIT


class BenchmarkRequest(BaseModel):
    scene: int = Field(default=0, ge=0, lt=SCENE_COUNT)


class Reset(BaseModel):
    """Restart the world, optionally from another seed image."""

    type: Literal["reset"] = "reset"
    scene: int | None = Field(default=None, ge=0, lt=SCENE_COUNT)


class ResetApplied(BaseModel):
    generation: int
    type: Literal["reset_applied"] = "reset_applied"
    scene: int


ClientMessage = Annotated[
    Commands | Setup | Reset,  # type: ignore[valid-type]
    Field(discriminator="type"),
]
ServerMessage = Annotated[
    Configured
    | ResetApplied
    | Trace
    | WorldProgress
    | SessionReference
    | fal.wma.ErrorMessage
    | fal.wma.StreamExhaustedMessage,
    Field(discriminator="type"),
]

CONTRACT = fal.wma.RealtimeContract(
    media=fal.wma.MediaContract(
        receive=(fal.wma.Track(kind="video", width=WIDTH, height=HEIGHT),)
    ),
    client_messages=ClientMessage,
    server_messages=ServerMessage,
    interaction=CommandWorld(
        commands=CommandState(Commands, "/active", "/activated"),
        setup=SerialAction(Setup, Configured),
        reset=SerialAction(Reset, ResetApplied),
        errors=CommandErrors(fal.wma.ErrorMessage, "/error"),
        ended=fal.wma.StreamExhaustedMessage,
    ),
    client_message_examples=(
        fal.wma.MessageExample(
            name="Walk forward", payload={"type": "commands", "active": ["forward"]}
        ),
        fal.wma.MessageExample(
            name="Turn right while walking",
            payload={"type": "commands", "active": ["forward", "look_right"]},
        ),
        fal.wma.MessageExample(name="Stop", payload={"type": "commands", "active": []}),
        fal.wma.MessageExample(name="Restart", payload={"type": "reset"}),
    ),
)

KEY_ORDER = tuple(name.upper() for name in COMMANDS)
KEY_CONFLICTS = tuple((a.upper(), b.upper()) for a, b in CONFLICTS)


def axis(keys: dict[str, bool], positive: str, negative: str) -> float:
    """+1, -1 or 0. Opposite keys held together cancel."""
    return float(keys[positive]) - float(keys[negative])


def conditioning(keys: dict[str, bool]):
    """Map sampled keys to Matrix-Game's [W, S, A, D] keyboard and [pitch, yaw] mouse."""
    forward, back = keys["FORWARD"], keys["BACK"]
    left, right = keys["LEFT"], keys["RIGHT"]
    if forward and back:
        forward = back = False
    if left and right:
        left = right = False
    keyboard = [float(forward), float(back), float(left), float(right)]
    mouse = [
        CAMERA_STEP * axis(keys, "LOOK_UP", "LOOK_DOWN"),
        CAMERA_STEP * axis(keys, "LOOK_RIGHT", "LOOK_LEFT"),
    ]
    return keyboard, mouse


@dataclass
class World:
    """Per-session generation state."""

    conditions: dict[str, Any]
    noise: Any
    vae_cache: list[Any]
    stream: Any = None
    start_latent: int = 0

    @property
    def finished(self) -> bool:
        return self.start_latent + LATENT_PER_CHUNK > MAX_LATENT_FRAMES


class Engine:
    """Loads the pinned upstream code and weights, and generates one chunk at a time."""

    def load(self) -> None:
        import sys

        import torch
        from huggingface_hub import snapshot_download

        self.stages = {}
        stage_start = time.monotonic()
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        repo = DATA_DIR / f"Matrix-Game-{UPSTREAM_SHA}"
        if not (repo / "Matrix-Game-2").is_dir():
            # Clone into a private folder, then move it into place. A failed or
            # concurrent first start then never leaves a partial clone in /data.
            staging = Path(tempfile.mkdtemp(dir=DATA_DIR, prefix="clone-"))
            # mkdtemp uses 0700, and this folder becomes the clone.
            staging.chmod(0o755)
            try:
                for args in (
                    ("init", "-q"),
                    ("remote", "add", "origin", UPSTREAM_URL),
                    ("sparse-checkout", "set", "Matrix-Game-2"),
                    ("fetch", "-q", "--depth", "1", "origin", UPSTREAM_SHA),
                    ("checkout", "-q", "FETCH_HEAD"),
                ):
                    subprocess.run(["git", "-C", str(staging), *args], check=True)
                try:
                    staging.rename(repo)
                except OSError:
                    # Another runner moved its clone into place first.
                    if not (repo / "Matrix-Game-2").is_dir():
                        raise
            finally:
                shutil.rmtree(staging, ignore_errors=True)
        self.code = repo / "Matrix-Game-2"
        sys.path.insert(0, str(self.code))

        self.record("upstream_code", stage_start)
        stage_start = time.monotonic()
        weights = Path(
            snapshot_download(
                WEIGHTS_REPO,
                revision=WEIGHTS_SHA,
                local_dir=DATA_DIR / "weights",
                allow_patterns=[
                    "Wan2.1_VAE.pth",
                    "models_clip_open-clip-xlm-roberta-large-vit-huge-14.pth",
                    "xlm-roberta-large/*",
                    "base_distilled_model/*",
                ],
            )
        )

        self.record("weight_files", stage_start)
        stage_start = time.monotonic()
        # Upstream modules. They resolve relative to the repo, so import after sys.path.
        from demo_utils.vae_block3 import VAEDecoderWrapper
        from omegaconf import OmegaConf
        from pipeline import CausalInferenceStreamingPipeline
        from safetensors.torch import load_file
        from torchvision.transforms import v2
        from utils.wan_wrapper import WanDiffusionWrapper
        from wan.vae.wanx_vae import get_wanx_vae_wrapper

        self.torch = torch
        self.device = torch.device("cuda")
        self.dtype = torch.bfloat16
        config = OmegaConf.load(
            self.code / "configs/inference_yaml/inference_universal.yaml"
        )

        self.record("imports_and_config", stage_start)
        stage_start = time.monotonic()
        generator = WanDiffusionWrapper(
            model_config=str(self.code / "configs/distilled_model/universal"),
            timestep_shift=config.model_kwargs.timestep_shift,
            is_causal=True,
        )
        decoder = VAEDecoderWrapper()
        vae_weights = torch.load(weights / "Wan2.1_VAE.pth", map_location="cpu")
        decoder.load_state_dict(
            {k: v for k, v in vae_weights.items() if "decoder." in k or "conv2" in k}
        )
        decoder.to(self.device, torch.float16).requires_grad_(False).eval()

        pipeline = CausalInferenceStreamingPipeline(
            config, generator=generator, vae_decoder=decoder
        )
        pipeline.generator.load_state_dict(
            load_file(str(weights / "base_distilled_model/base_distill.safetensors"))
        )
        self.pipeline = pipeline.to(device=self.device, dtype=self.dtype)
        self.pipeline.vae_decoder.to(torch.float16)

        torch.cuda.synchronize()
        self.record("generator_and_decoder", stage_start)
        stage_start = time.monotonic()
        vae = get_wanx_vae_wrapper(str(weights), torch.float16)
        vae.requires_grad_(False)
        vae.eval()
        self.vae = vae.to(self.device, self.dtype)

        torch.cuda.synchronize()
        self.record("image_encoder_and_clip", stage_start)
        self.transform = v2.Compose(
            [
                v2.Resize(size=(HEIGHT, WIDTH), antialias=True),
                v2.ToTensor(),
                v2.Normalize(mean=[0.5, 0.5, 0.5], std=[0.5, 0.5, 0.5]),
            ]
        )
        self.scenes = sorted((self.code / "demo_images/universal").iterdir())
        if len(self.scenes) != SCENE_COUNT:
            raise RuntimeError("seed images differ from the pinned upstream commit")
        self.encoded: dict[tuple[int, str], dict] = {}

    def record(self, stage, start):
        self.stages[stage] = round((time.monotonic() - start) * 1000, 1)
        logger.info("model_setup stage=%s ms=%.1f", stage, self.stages[stage])

    def seed_tensor(self, scene, image):
        from PIL import Image

        if image is None:
            with Image.open(self.scenes[scene]) as source:
                image = source.convert("RGB")
        # Center-crop to the model's 640x352 aspect ratio, as upstream does.
        w, h = image.size
        if h / w > HEIGHT / WIDTH:
            new_w, new_h = w, int(w * HEIGHT / WIDTH)
        else:
            new_w, new_h = int(h * WIDTH / HEIGHT), h
        left, top = (w - new_w) // 2, (h - new_h) // 2
        image = image.crop((left, top, left + new_w, top + new_h))
        tensor = self.transform(image)[None, :, None].to(self.device, self.dtype)

        return tensor

    def encode_scene(self, scene, image, mode):
        # Only immutable, bundled conditioning may outlive a visitor.
        if mode != "progressive" and image is None and (scene, mode) in self.encoded:
            return self.encoded[(scene, mode)], None
        seed = self.seed_tensor(scene, image)
        stream = None
        if mode in {"progressive", "prefill"}:
            stream = ProgressiveConditioning(self.vae, seed, MAX_LATENT_FRAMES)
            stream.ensure(LATENT_PER_CHUNK)
            cond = stream.conditioning
            if mode == "prefill":
                while stream.ready < MAX_LATENT_FRAMES:
                    stream.ensure(
                        min(stream.ready + LATENT_PER_CHUNK, MAX_LATENT_FRAMES)
                    )
                stream = None
        else:
            encoded = eager_latents(self.vae, seed, MAX_LATENT_FRAMES)
            mask = encoded.new_zeros((1, 4, *encoded.shape[2:]))
            mask[:, :, :1] = 1
            cond = self.torch.cat((mask, encoded), dim=1).to(self.dtype)
        base = {
            "cond_concat": cond,
            "visual_context": self.vae.clip.encode_video(seed).to(self.dtype),
        }
        if image is None and mode != "progressive":
            # Bound GPU memory to the most recently used bundled scene.
            self.encoded = {(scene, mode): base}
        return base, stream

    def new_world(self, scene, image=None, mode="eager", noise_seed=None) -> World:
        """Reset all mutable GPU state and prepare the selected seed."""
        from demo_utils.constant import ZERO_VAE_CACHE

        torch, pipe = self.torch, self.pipeline
        if noise_seed is not None:
            torch.manual_seed(noise_seed)
        base, stream = self.encode_scene(scene, image, mode)
        frames = (MAX_LATENT_FRAMES - 1) * 4 + 1
        conditions = {
            **base,
            "keyboard_cond": torch.zeros(1, frames, 4, device=self.device).to(
                self.dtype
            ),
            "mouse_cond": torch.zeros(1, frames, 2, device=self.device).to(self.dtype),
        }
        pipe._initialize_kv_cache(1, self.dtype, self.device)
        pipe._initialize_kv_cache_mouse_and_keyboard(1, self.dtype, self.device)
        pipe._initialize_crossattn_cache(1, self.dtype, self.device)
        noise = torch.randn(
            [1, 16, MAX_LATENT_FRAMES, 44, 80], device=self.device, dtype=self.dtype
        )
        return World(conditions, noise, [None] * len(ZERO_VAE_CACHE), stream)

    def step(self, world: World, keys: dict[str, bool]):
        """Generate one chunk under the given keys. Returns uint8 frames [T, H, W, 3]."""
        from einops import rearrange
        from pipeline.causal_inference import cond_current

        torch, pipe = self.torch, self.pipeline
        keyboard, mouse = conditioning(keys)
        action = {
            "keyboard": torch.tensor(keyboard, device=self.device),
            "mouse": torch.tensor(mouse, device=self.device),
        }
        start = world.start_latent
        block = LATENT_PER_CHUNK
        if world.stream is not None:
            world.stream.ensure(start + block)
        step_cond, world.conditions = cond_current(
            world.conditions, start, block, replace=action, mode="universal"
        )
        noisy = world.noise[:, :, start : start + block]

        def call(latents, timestep):
            return pipe.generator(
                noisy_image_or_video=latents,
                conditional_dict=step_cond,
                timestep=timestep,
                kv_cache=pipe.kv_cache1,
                kv_cache_mouse=pipe.kv_cache_mouse,
                kv_cache_keyboard=pipe.kv_cache_keyboard,
                crossattn_cache=pipe.crossattn_cache,
                current_start=start * pipe.frame_seq_length,
            )[1]

        steps = pipe.denoising_step_list
        for index, current in enumerate(steps):
            timestep = torch.ones([1, block], device=self.device, dtype=torch.int64)
            timestep = timestep * current
            denoised = call(noisy, timestep)
            if index < len(steps) - 1:
                flat = rearrange(denoised, "b c f h w -> (b f) c h w")
                nxt = steps[index + 1] * torch.ones(
                    [block], device=self.device, dtype=torch.long
                )
                noisy = pipe.scheduler.add_noise(flat, torch.randn_like(flat), nxt)
                noisy = rearrange(noisy, "(b f) c h w -> b c f h w", b=1)
        # Write the clean chunk into the KV cache so the next chunk can attend to it.
        call(denoised, torch.ones_like(timestep) * pipe.args.context_noise)

        video, world.vae_cache = pipe.vae_decoder(
            denoised.transpose(1, 2).half(), *world.vae_cache
        )
        world.start_latent += block
        pixels = ((video[0].float() + 1) * 127.5).clamp(0, 255)
        return pixels.permute(0, 2, 3, 1).to(torch.uint8).cpu().numpy()


def decode_seed(payload):
    """Only accept a browser-normalized JPEG with the expected decoded size."""
    from PIL import Image

    try:
        data = base64.b64decode(payload, validate=True)
        with Image.open(io.BytesIO(data), formats=["JPEG"]) as source:
            if source.size != (WIDTH, HEIGHT):
                raise ValueError
            return source.convert("RGB")
    except (ValueError, OSError, binascii.Error) as exc:
        raise ValueError("Choose a 640 × 352 JPEG under 36 KiB.") from exc


def mark_frame(frame, generation, sequence):
    code = (10 << 20) | ((generation & 15) << 16) | sequence
    for cell in range(24):
        frame[:12, cell * 8 : (cell + 1) * 8] = 235 if code & (1 << (23 - cell)) else 16


class WorldFrames(asyncio.Queue):
    """Filter old epochs at consumption, including a put that crossed a reset."""

    def __init__(self):
        super().__init__(maxsize=FRAMES_PER_CHUNK)
        self.generation = 0
        self.dropped = 0

    def set_lead(self, frames):
        # Setup runs on this queue's event loop; a smaller limit applies to future puts.
        self._maxsize = frames

    async def get(self):
        while True:
            generation, frame = await super().get()
            if generation == self.generation:
                return frame
            self.dropped += 1
            self.task_done()

    def advance(self, generation):
        self.generation = generation
        while not self.empty():
            self.get_nowait()
            self.dropped += 1
            self.task_done()


class WorldSession:
    """One browser session: control state, a frame queue and a generation thread."""

    def __init__(self, engine: Engine, session: Any) -> None:
        self.engine = engine
        self.session = session
        self.loop = asyncio.get_running_loop()
        self.keys = fal.wma.KeyState(KEY_ORDER, KEY_CONFLICTS)
        # One chunk of frames. A full queue pauses generation, which limits latency.
        self.frames = WorldFrames()
        self.stop = threading.Event()
        self.lock = threading.Lock()
        self.restart: tuple | None = None
        self.epoch = 0
        self.sequence = 0
        self.support_code = secrets.token_hex(6)
        self.control_messages = 0
        self.sampled_messages = 0
        self.control_samples = 0
        self.total_frames = 0
        self.world_frames = 0
        self.worlds_started = 0
        self.last_scene = None
        self.end_reason = "session_closed"
        self.step_ms = deque(maxlen=MAX_LATENT_FRAMES // LATENT_PER_CHUNK)
        self.pending_edge = None
        self.signal = threading.Event()
        self.fallback = None
        session.on_channel_open(self.channel_open)
        self.configured = False
        self.thread = threading.Thread(target=self.run, name="matrix-game", daemon=True)
        session.on_message("commands", self.on_commands)
        session.on_message("setup", self.on_setup)
        session.on_message("reset", self.on_reset)

    def channel_open(self):
        self.session.send(SessionReference(support_code=self.support_code).model_dump())
        # Stock clients receive the bundled default after a brief setup grace period.
        self.fallback = self.loop.call_later(2, self.default_if_needed)

    def default_if_needed(self):
        if not self.configured and not self.epoch and not self.stop.is_set():
            self.request_restart(0, None)

    # Handlers run on the session event loop.
    def on_commands(self, message: dict[str, Any]) -> None:
        try:
            parsed = Commands.model_validate(message)
        except ValueError as exc:
            self.session.send({"type": "error", "error": str(exc)[:200]})
            return
        with self.lock:
            self.control_messages += 1
            self.keys.update(list(parsed.active), list(parsed.activated))
            self.sequence = parsed.seq
            if parsed.activated:
                self.pending_edge = parsed.seq

    def on_setup(self, message: dict[str, Any]) -> None:
        if self.configured:
            self.session.send({"type": "error", "error": "setup is accepted once"})
            return
        try:
            parsed = Setup.model_validate(message)
            image = decode_seed(parsed.image) if parsed.image is not None else None
        except ValueError:
            self.session.send(
                {
                    "type": "error",
                    "error": "Invalid setup or image. Choose another image.",
                }
            )
            return
        self.configured = True
        self.frames.set_lead(parsed.lead)
        self.request_restart(
            -1 if image is not None else parsed.scene,
            Configured,
            image,
            parsed.debug,
            parsed.mode,
            parsed.noiseSeed,
        )

    def on_reset(self, message: dict[str, Any]) -> None:
        try:
            parsed = Reset.model_validate(message)
        except ValueError as exc:
            self.session.send({"type": "error", "error": str(exc)[:200]})
            return
        self.request_restart(parsed.scene, ResetApplied)

    def request_restart(self, scene, ack, image=None, debug=None, mode=None, seed=None):
        with self.lock:
            self.epoch += 1
            self.restart = (self.epoch, scene, ack, image, debug, mode, seed)
            self.sampled_messages = self.control_messages
            self.keys = fal.wma.KeyState(KEY_ORDER, KEY_CONFLICTS)
            self.sequence = 0
            self.pending_edge = None
            self.frames.advance(self.epoch)
            self.signal.set()

    def push(self, frame: Any) -> bool:
        """Queue a frame. Block while the queue is full. False when the session stops."""
        future = asyncio.run_coroutine_threadsafe(self.frames.put(frame), self.loop)
        while not self.stop.is_set():
            try:
                future.result(timeout=0.2)
                return True
            except concurrent.futures.TimeoutError:
                continue
        future.cancel()
        return False

    def run(self) -> None:
        scene, image, debug, mode, seed = 0, None, False, DEFAULT_MODE, None
        try:
            with self.engine.torch.inference_mode():
                while not self.stop.is_set():
                    self.signal.wait()
                    if self.stop.is_set():
                        return
                    with self.lock:
                        self.signal.clear()
                        (
                            epoch,
                            selected,
                            ack,
                            new_image,
                            opt_debug,
                            opt_mode,
                            opt_seed,
                        ) = self.restart
                    if selected is not None:
                        scene, image = selected, new_image
                    if opt_debug is not None:
                        debug, mode, seed = opt_debug, opt_mode, opt_seed
                    self.last_scene = scene
                    self.world_frames = 0
                    self.worlds_started += 1
                    started = time.monotonic()
                    world = self.engine.new_world(scene, image, mode, seed)
                    if epoch != self.epoch or self.stop.is_set():
                        continue
                    if ack is not None:
                        self.session.send(
                            ack(scene=scene, generation=epoch).model_dump()
                        )
                    if debug:
                        self.trace("prepare_world", started, epoch)
                    chunks = 0
                    while not self.stop.is_set() and epoch == self.epoch:
                        if world.finished:
                            self.end_reason = "frame_limit"
                            self.finish()
                            return
                        with self.lock:
                            keys = self.keys.sample()
                            if self.control_messages != self.sampled_messages:
                                self.control_samples += 1
                                self.sampled_messages = self.control_messages
                            seq = (
                                self.sequence
                                if self.pending_edge is None
                                else self.pending_edge
                            )
                            self.pending_edge = None
                        started = time.monotonic()
                        frames = self.engine.step(world, keys)
                        self.step_ms.append((time.monotonic() - started) * 1000)
                        self.total_frames += len(frames)
                        self.world_frames += len(frames)
                        if debug and (chunks == 0 or chunks % 10 == 0):
                            self.trace("generate_chunk", started, epoch, seq)
                        chunks += 1
                        if chunks == 1 or chunks % 4 == 0 or world.finished:
                            self.session.send(
                                WorldProgress(
                                    generation=epoch,
                                    generated=self.world_frames,
                                ).model_dump()
                            )
                        for frame in frames:
                            if epoch != self.epoch:
                                break
                            if debug:
                                mark_frame(frame, epoch, seq)
                            if not self.push((epoch, frame)):
                                return
                            try:
                                self.session.add_billable_units(1)
                            except RuntimeError:
                                return
                    del world
        except Exception:
            self.end_reason = "generation_error"
            logger.exception("generation failed")
            self.session.send({"type": "error", "error": "generation failed"})
            self.loop.call_soon_threadsafe(self.end_session)

    def trace(self, stage, start, epoch, seq=None):
        self.session.send(
            Trace(
                stage=stage,
                ms=round((time.monotonic() - start) * 1000, 1),
                generation=epoch,
                sequence=seq,
                gpu_mib=round(self.engine.torch.cuda.memory_allocated() / 2**20),
            ).model_dump()
        )

    def finish(self) -> None:
        self.session.send({"type": "stream_exhausted"})
        self.loop.call_soon_threadsafe(self.end_session)

    def end_session(self) -> None:
        async def close_later() -> None:
            await asyncio.sleep(1)  # Let the last control message leave.
            await self.session.close()

        self.session.create_task(close_later())

    def cap_billing(self) -> None:
        """Stop billing for frames that were billed but never reached playback.

        Runs after the generation thread has stopped and before billing is finalized.
        """
        undelivered = self.frames.dropped + self.frames.qsize()
        self.session.cap_billable_units(
            max(0.0, self.session.billable_units - undelivered)
        )

    async def stop_and_join(self) -> None:
        self.stop.set()
        self.signal.set()
        if self.fallback is not None:
            self.fallback.cancel()
        if self.thread.is_alive():
            await asyncio.to_thread(self.thread.join)
        timings = sorted(self.step_ms)
        print(
            json.dumps(
                {
                    "event": "world_session_end",
                    "support_code": self.support_code,
                    "request_id": self.session.request_id,
                    "reason": self.end_reason,
                    "worlds_started": self.worlds_started,
                    "last_scene": "upload"
                    if self.last_scene == -1
                    else self.last_scene,
                    "generated_frames": self.total_frames,
                    "last_world_frames": self.world_frames,
                    "control_messages": self.control_messages,
                    "chunks_with_new_input": self.control_samples,
                    "timed_chunks": len(timings),
                    "step_p95_ms": round(timings[math.ceil(0.95 * len(timings)) - 1], 1)
                    if timings
                    else None,
                }
            ),
            flush=True,
        )


class MatrixGameApp(
    fal.wma.App,
    python_version="3.12",
    keep_alive=60,
    min_concurrency=0,
    max_concurrency=1,
    max_multiplexing=1,
):
    local_python_modules: ClassVar[list[str]] = [
        "fal_demos.video.wma.matrix_conditioning",
        "fal_demos.video.wma.matrix_evaluation",
    ]
    machine_type = os.environ.get("MATRIX_MACHINE_TYPE", "GPU-H100")
    startup_timeout = 1800  # Loading about 12 GB of weights can take many minutes.
    requirements: ClassVar[list[str]] = [
        "fal[wma]==1.82.1",
        "torch==2.6.0",
        "torchvision==0.21.0",
        (
            "https://github.com/Dao-AILab/flash-attention/releases/download/v2.7.4.post1/"
            "flash_attn-2.7.4.post1+cu12torch2.6cxx11abiFALSE-cp312-cp312-linux_x86_64.whl"
        ),
        "numpy==2.2.6",
        "pillow==12.3.0",
        "diffusers==0.41.0",
        "transformers==5.20.2",
        "tokenizers==0.23.3",
        "accelerate==1.15.0",
        "huggingface_hub==1.33.0",
        "omegaconf==2.4.0",
        "einops==0.8.2",
        "easydict==1.13",
        "ftfy==6.3.1",
        "regex==2026.9.29",
        "scipy==1.18.1",
        "safetensors==0.8.0",
        "sentencepiece==0.2.2",
        "open_clip_torch==3.3.0",
        "opencv-python-headless==5.0.0.93",
        "imageio==2.38.1",
        "av==17.1.0",
        "tqdm==4.70.1",
        "packaging==26.3",
        "requests==2.34.2",
        "pydantic>=2,<3",
    ]
    realtime_contract = CONTRACT

    def setup(self) -> None:
        self.engine = Engine()
        self.engine.load()
        # Warm the caches and decoder before the first session.
        started = time.monotonic()
        with self.engine.torch.inference_mode():
            world = self.engine.new_world(0, mode=DEFAULT_MODE)
            self.engine.step(world, {key: False for key in KEY_ORDER})
        self.engine.record("first_chunk_warmup", started)
        self.slot = fal.wma.SessionSlot()

    @fal.endpoint("/ready")
    async def readiness(self) -> dict:
        return {"ready": True, "stages_ms": self.engine.stages}

    @fal.endpoint("/benchmark")
    async def benchmark(self, request: BenchmarkRequest) -> dict:
        if not self.slot.try_acquire():
            raise RuntimeError("Benchmark requires an idle runner")
        try:
            seed = self.engine.seed_tensor(request.scene, None)
            result = await asyncio.to_thread(
                benchmark_conditioning, self.engine.vae, seed
            )
            return {**result, "setup_ms": self.engine.stages}
        finally:
            self.slot.release()

    @fal.endpoint("/evaluate")
    async def evaluate(self, request: BenchmarkRequest) -> dict:
        if not self.slot.try_acquire():
            raise RuntimeError("Evaluation requires an idle runner")
        try:
            return await asyncio.to_thread(
                quality_and_cadence,
                self.engine,
                request.scene,
                "progressive",
                KEY_ORDER,
            )
        finally:
            self.slot.release()

    async def create_backend(self, session):
        from aiortc import RTCConfiguration

        # One session at a time: the KV caches belong to the runner, not the session.
        if not self.slot.try_acquire():
            raise fal.wma.AppError(
                status_code=503,
                errors=[
                    fal.wma.Error(
                        loc=["body"],
                        msg="Another session is active on this runner. Retry.",
                        type="session_busy",
                        input=None,
                    )
                ],
                retryable=True,
                billing_units=0,
            )
        session.defer(self.slot.release)
        world = WorldSession(self.engine, session)
        # Deferred cleanups run in reverse: join the thread, cap billing, release the slot.
        session.defer(world.cap_billing)
        session.defer(world.stop_and_join)

        (
            servers,
            _,
        ) = await fal.wma.RunnerIceConfig.from_bridge().build_ice_servers_async(
            session.offer.ice_servers, forwarded_status=session.offer.ice_status
        )
        track = fal.wma.make_video_queue_track(
            world.frames, FPS, rebase_after_stall=True
        )
        world.thread.start()
        return fal.wma.AiortcPeer(
            session,
            lambda pc: pc.addTrack(track),
            rtc_configuration=RTCConfiguration(iceServers=servers),
            disconnected_grace_seconds=10,
        )
