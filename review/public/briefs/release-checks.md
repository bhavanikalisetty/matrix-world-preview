# Release-test the browser quick start

Suggested owners: fal developer experience, WMA SDK and the example maintainers. Status: product proposal.

## Scope

Start in “Connect a browser to WMA” and the Matrix-Game deployment guide. Preserve the existing minimal install. Add a tested compatibility pair, recovery example and end-of-run verification.

1. Pin the tested Python runtime, fal package, JavaScript client, proxy and server runtime. Install into clean environments. Verify import paths, then verify one actual displayed media frame and an acknowledged control. Update documented versions only after the complete test passes.
2. Provide a cheap local test with a delayed upstream response. The streaming proxy must handle timeout and client abort without terminating the process. Follow a canceled or failed attempt with a new successful request. Preserve stream backpressure and pass-through behavior for a working connection.
3. Use an authenticated, tightly scoped server-side proxy for the private integration. Keep fal credentials out of browser bundles. Avoid echoing input media or ICE addresses in public logs.
4. Add periodic integration checks for new deployment, new runner with persisted artifacts, warm default ICE and forced TURN. Verify explicit disconnect, cancel during open, model exhaustion and a second overlapping attempt. Start new signaling on retry. Maintain separate contracts for in-session reset and fresh connection.
5. Explain the difference between leaving the viewer and disconnecting. Show the idle countdown after the minimum reaches zero. Check `fal apps runners APP --state pending setup idle running --json` and `fal apps gpus APP --json`, allowing for metrics refresh. A successful empty active-runner list and zero allocated GPUs verify shutdown.

## Add a key-scope test

On the tested queue path, submit-only allowed job creation while status and result returned 404. An API preset worked. Repeat with submit, read and cancel scopes using a server-side key. Exercise submit, status, result and cancel from a fresh test account. Document the minimum endpoint scopes beside the example and cover wrong-account and unknown-request cases too. Do not disclose other accounts' job existence in error messages. An owner key must never appear in browser JavaScript.

## Adoption and cost

Put a last-tested date and failing symptom next to each tested SDK pair. Run cheap tests on changes. Budget and schedule real-GPU checks by release, with a maximum runner count and cleanup on failure. Track clean install to first displayed frame, time to diagnose and support requests per newly deployed WMA app.
