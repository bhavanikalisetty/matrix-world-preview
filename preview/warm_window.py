# /// script
# requires-python = ">=3.12"
# dependencies = ["fal==1.82.1", "httpx>=0.27,<1"]
# ///
"""Keep one private demo available for a bounded window without changing its warm floor."""

import argparse
import time

import httpx
from fal.api.client import SyncServerlessClient
from fal.sdk import get_credentials


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", default="bhavanikalisetty/matrix-world-preview")
    parser.add_argument(
        "--admission", default="bhavanikalisetty/world-preview-admission"
    )
    parser.add_argument("--minutes", type=float, default=95)
    args = parser.parse_args()
    if not 0 < args.minutes <= 150:
        parser.error("Choose a window between zero and 150 minutes.")
    control = SyncServerlessClient()
    deadline = time.monotonic() + args.minutes * 60
    queued = None
    with httpx.Client(timeout=35) as http:
        try:
            while time.monotonic() < deadline:
                headers = get_credentials().to_headers()
                # This probe warms admission without occupying its visitor lease.
                http.post(
                    "https://fal.run/" + args.admission,
                    headers=headers,
                    json={"op": "poll", "owner": "operator-window-preflight-00000000"},
                ).raise_for_status()
                states = [
                    r.state
                    for r in control.apps.runners(
                        args.app.split("/")[-1],
                        state=["pending", "setup", "running", "idle"],
                    )
                ]
                if queued:
                    result = http.get(queued["status_url"], headers=headers)
                    result.raise_for_status()
                    if result.json()["status"] == "COMPLETED":
                        data = http.get(queued["response_url"], headers=headers)
                        data.raise_for_status()
                        if not data.json().get("ready"):
                            raise RuntimeError("GPU readiness probe failed")
                        queued = None
                        print(
                            "Runner ready. Verify one generated frame and one turn in the browser.",
                            flush=True,
                        )
                elif not any(
                    str(s).upper().endswith(("RUNNING", "PENDING", "SETUP"))
                    for s in states
                ):
                    result = http.post(
                        "https://queue.fal.run/" + args.app + "/ready",
                        headers=headers,
                        json={},
                    )
                    result.raise_for_status()
                    queued = result.json()
                time.sleep(
                    min(4 if queued else 25, max(0, deadline - time.monotonic()))
                )
        except KeyboardInterrupt:
            pass
        finally:
            if queued:
                http.put(queued["cancel_url"], headers=get_credentials().to_headers())
            print(
                "Warm window ended. The 60-second idle timer releases the GPU.",
                flush=True,
            )


if __name__ == "__main__":
    main()
