import asyncio
import base64
import io
import json
import unittest
from contextlib import nullcontext, redirect_stdout
from types import SimpleNamespace
from unittest.mock import Mock

from PIL import Image

from fal_demos.video.wma.matrix_game import (
    Setup,
    WorldFrames,
    WorldSession,
    decode_seed,
)
from preview.admission import Operation, Seat


class SeatTests(unittest.TestCase):
    def test_busy_retry_cancel_and_reap(self):
        clock = [0.0]
        seat = Seat(lambda: clock[0])
        a, b = "a" * 32, "b" * 32

        def op(action, owner, value=""):
            return seat.apply(Operation(op=action, owner=owner, value=value))

        self.assertEqual(op("enter", a)["state"], "submit")
        self.assertEqual(op("enter", a)["state"], "preparing")
        self.assertEqual(op("enter", b)["state"], "busy")
        op("attach", a, "test-job")
        clock[0] = 70
        self.assertEqual(op("poll", a)["job"], "test-job")
        self.assertEqual(op("release", a)["job"], "test-job")
        self.assertEqual(op("enter", a)["state"], "closed")
        self.assertEqual(op("enter", b)["state"], "submit")
        # A late cancel from the earlier visitor cannot evict the new owner.
        op("release", a)
        op("ready", b)
        self.assertEqual(op("signal", b)["state"], "ready")
        self.assertEqual(op("signal", b)["state"], "conflict")
        op("bind", b, "session-id")
        self.assertEqual(op("heartbeat", b, "wrong-id")["state"], "expired")
        self.assertEqual(op("heartbeat", b, "session-id")["state"], "ready")
        clock[0] = 200
        self.assertEqual(op("poll", b)["state"], "expired")

    def test_polls_outlive_upstream_header_timeout(self):
        clock = [0]
        seat = Seat(lambda: clock[0])

        def run(op, value=""):
            return seat.apply(Operation(op=op, owner="owner" * 8, value=value))["state"]

        self.assertEqual(run("enter"), "submit")
        self.assertEqual(run("attach", "cold-readiness-job"), "preparing")
        for t in range(4, 721, 4):
            clock[0] = t
            self.assertEqual(run("poll"), "preparing")
        self.assertEqual(run("ready"), "ready")
        self.assertEqual(run("signal"), "ready")


class FramesTests(unittest.IsolatedAsyncioTestCase):
    async def test_reset_invalidates_a_put_already_waiting(self):
        frames = WorldFrames()
        frames.set_lead(1)
        await frames.put((0, "old"))
        pending = asyncio.create_task(frames.put((0, "also old")))
        await asyncio.sleep(0)
        frames.advance(1)
        await pending
        consumer = asyncio.create_task(frames.get())
        await frames.put((1, "right image"))
        self.assertEqual(await consumer, "right image")
        frames.task_done()
        self.assertEqual(frames.dropped, 2)
        await asyncio.wait_for(frames.join(), 0.5)


class SessionSummaryTests(unittest.IsolatedAsyncioTestCase):
    async def test_full_world_and_fast_inputs_have_one_terminal_summary(self):
        peer = Mock(request_id="test-request")
        state = SimpleNamespace(finished=False)
        engine = Mock()
        engine.torch.inference_mode = nullcontext
        engine.new_world.return_value = state
        world = WorldSession(engine, peer)
        world.finish = (
            Mock()
        )  # Capture completion without scheduling a real WebRTC close.
        world.push = Mock(return_value=True)
        world.channel_open()
        world.on_setup({"scene": 12})
        for sequence in range(1, 5):
            world.on_commands(
                {"type": "commands", "seq": sequence, "active": ["forward"]}
            )

        def last_chunk(state, keys):
            state.finished = True
            return range(9)

        engine.step.side_effect = last_chunk
        world.run()
        output = io.StringIO()
        with redirect_stdout(output):
            await world.stop_and_join()

        summary = json.loads(output.getvalue())
        events = [call.args[0] for call in peer.send.call_args_list]
        reference = next(x for x in events if x["type"] == "session_reference")
        progress = next(x for x in events if x["type"] == "world_progress")
        self.assertEqual(reference["support_code"], summary["support_code"])
        self.assertEqual(progress["generated"], summary["last_world_frames"])
        self.assertEqual(summary["reason"], "frame_limit")
        self.assertEqual(summary["control_messages"], 4)
        self.assertEqual(summary["chunks_with_new_input"], 1)
        self.assertEqual(summary["timed_chunks"], 1)

    async def test_peer_can_close_before_the_worker_starts(self):
        world = WorldSession(Mock(), Mock(request_id="test-request"))
        output = io.StringIO()
        with redirect_stdout(output):
            await world.stop_and_join()
        summary = json.loads(output.getvalue())
        self.assertEqual(summary["reason"], "session_closed")
        self.assertEqual(summary["generated_frames"], 0)
        self.assertIsNone(summary["step_p95_ms"])


class ImageTests(unittest.TestCase):
    def test_only_normalized_jpeg_is_accepted(self):
        def encoded(size, fmt):
            stream = io.BytesIO()
            Image.new("RGB", size).save(stream, fmt)
            return base64.b64encode(stream.getvalue()).decode()

        self.assertEqual(decode_seed(encoded((640, 352), "JPEG")).size, (640, 352))
        for data in [encoded((1, 1), "JPEG"), encoded((640, 352), "PNG"), "not jpeg"]:
            with self.assertRaises(ValueError):
                decode_seed(data)
        with self.assertRaises(ValueError):
            Setup(image="z" * 50000)
