import asyncio
import base64
import io
import unittest

from PIL import Image

from fal_demos.video.wma.matrix_game import Setup, WorldFrames, decode_seed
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
