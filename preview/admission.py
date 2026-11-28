"""One short-lived seat for a private, single-GPU preview. The browser refreshes its lease."""

import time
from typing import ClassVar, Literal

import fal
from pydantic import BaseModel, Field


class Operation(BaseModel):
    op: Literal[
        "enter", "poll", "release", "attach", "ready", "signal", "bind", "heartbeat"
    ]
    owner: str = Field(min_length=32, max_length=128)
    value: str = Field(default="", max_length=128)


class Seat:
    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.room = None
        self.cancelled = {}

    def apply(self, cmd):
        now = self.clock()
        self.cancelled = {k: t for k, t in self.cancelled.items() if t > now}
        room = self.room
        if room and (now >= room["expires"] or now >= room["end"]):
            self.room = room = None
        if cmd.op == "release":
            self.cancelled[cmd.owner] = now + 90
            if room and room["owner"] == cmd.owner:
                self.room = None
                return {
                    "state": "closed",
                    "job": room["job"] if room["state"] == "preparing" else "",
                }
            return {"state": "closed"}
        if cmd.owner in self.cancelled:
            return {"state": "closed"}
        if cmd.op == "enter" and not room:
            self.room = room = {
                "owner": cmd.owner,
                "state": "preparing",
                "expires": now + 90,
                "end": now + 25 * 60,
                "claim_until": now + 45,
                "job": "",
                "session": "",
                "signaling": False,
            }
            return {"state": "submit"}
        if not room or room["owner"] != cmd.owner:
            return {"state": "busy" if cmd.op == "enter" else "expired"}
        room["expires"] = now + 90
        if (
            cmd.op in {"poll", "enter"}
            and not room["job"]
            and now >= room["claim_until"]
        ):
            # A gateway can die between taking the seat and attaching the queued job.
            # Expire a stranded attempt so a fresh Enter can acquire the slot.
            self.room = None
            self.cancelled[cmd.owner] = now + 90
            return {"state": "expired"}
        if cmd.op == "attach":
            if room["job"] and room["job"] != cmd.value:
                return {"state": "conflict"}
            room["job"] = cmd.value
        elif cmd.op == "ready":
            room["state"] = "ready"
        elif cmd.op == "signal":
            if room["state"] != "ready" or room["signaling"]:
                return {"state": "conflict"}
            room["signaling"] = True
        elif cmd.op == "bind":
            if not room["signaling"]:
                return {"state": "conflict"}
            room["session"] = cmd.value
        elif cmd.op == "heartbeat" and (
            not room["session"] or cmd.value != room["session"]
        ):
            return {"state": "expired"}
        return {"state": room["state"], "job": room["job"]}


class PreviewAdmission(
    fal.App,
    python_version="3.12",
    keep_alive=120,
    min_concurrency=0,
    max_concurrency=1,
    max_multiplexing=8,
):
    machine_type = "S"
    requirements: ClassVar[list[str]] = ["fal==1.82.1", "pydantic>=2,<3"]

    def setup(self):
        self.seat = Seat()

    @fal.endpoint("/")
    async def operate(self, cmd: Operation) -> dict:
        # All mutations finish on this event loop before yielding to another request.
        return self.seat.apply(cmd)
