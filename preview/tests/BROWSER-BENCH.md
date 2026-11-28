# Measure first entry and steering

This harness opens the real preview in Chromium. Each visit consumes a real fal session. Keep one GPU warm for a paired study, disconnect the preflight, then release the GPU after the study. Record the runner revision and account usage window alongside the output. The harness uses the same preview invite as a visitor.

## Run the study

Use Node 22 or newer. Install Playwright 1.58.2 outside the repo, or point `--playwright` at an existing installation. `--channel chrome` uses an installed stable Chrome. Omit it to use Playwright's matching Chromium, installed with `playwright install chromium`.

```sh
npm install --prefix /tmp/matrix-bench-tools playwright@1.58.2
export PREVIEW_URL=http://127.0.0.1:3000
# Supply PREVIEW_INVITE through your shell's private secret mechanism.
node preview/tests/browser-bench.mjs \
  --playwright /tmp/matrix-bench-tools/node_modules/playwright \
  --channel chrome --pairs 10 --seconds 12 --control-check \
  --out /tmp/matrix-browser-study.json
```

For a smoke test, use `--pairs 1 --seconds 5` and a separate output file. `--headed` opens a visible window. Keep it in the foreground. `--relay` forces TURN for a separate network-path test. Compare runs from the same browser, network, region and runner configuration. Results from a local browser do not establish European performance.

### Compare conditioning and frame queue depth

Choose `eager`, `progressive`, or `prefill` independently for each arm. `eager` uses the reference encoder. `progressive` prepares conditioning as play advances. `prefill` prepares conditioning before playback and can reuse the verified constant tail. Each arm may request a queue lead of 3, 6, or 12 frames. An omitted lead uses the deployment's default. Confirm the served revision supports the selected mode and lead.

| Question | Additional flags |
|---|---|
| Does preparing the verified tail before play improve entry and preserve cadence? | `--reference eager --candidate prefill --reference-lead 12 --candidate-lead 12` |
| How much input delay does a smaller queue remove? | `--reference prefill --candidate prefill --reference-lead 12 --candidate-lead 3` |
| How much does the same configuration vary? | `--reference prefill --candidate prefill --reference-lead 6 --candidate-lead 6` |

For a historical comparison, `--candidate prefill --candidate-only` collects one candidate visit per fixture. Join that file to the reference file by `pair`, `fixtureHash`, and `noiseSeed`. Record both revisions, network paths, queue settings, test windows and failed visits. The two arms came from separate time windows, so report the result as a historical comparison. The new file reports zero contemporaneous pairs. A prospective paired study alternates the order of visits within each pair and supports a stronger comparison.

The program writes each result atomically and prints only the pair, mode, timing and outcome. If two visits fail in succession, it stops. `--resume` continues missing visits with the same options and retains failures. To repeat failed attempts, use a separate results file and report both. The JSON contains timing, aggregate pixel differences and fixture fingerprints. It excludes the invite, session identifiers, media, addresses and credentials.

## Read the results

Each pair uses a distinct crop of one of the bundled source images and the same noise seed. Both visits upload the image through the normal control. The order alternates between reference-first and candidate-first. Each row records the arm, conditioning mode, queue-lead override and variant label. `pairedMetrics` uses complete pairs and reports the candidate minus reference change within each pair before taking the median. `firstFrameMs` begins at Enter and ends at the first browser presentation carrying the acknowledged world generation. `wmaToFirstFrameMs` starts when the browser begins signaling. `readinessWaitMs` measures the app's readiness poll. The service may already have a ready runner when this interval begins.

The browser holds the right-arrow key one second after playback starts, then releases it after two seconds. `inputToDisplayMs` measures the first presentation marked with the key-down sequence. `latestMarkedInputMs` may refer to key release. `presentedFps` and frame gaps cover the marked playback window. An activation requires a matching generation, a visible browser frame, and a matching key-down marker. Failed attempts stay in the report. A visit that lost its foreground position fails the presentation check.

Review the first-frame luminance correlation and mean absolute difference alongside the actual pictures. These low-resolution measurements can flag an unexpected scene. A universal threshold would overstate what the metric establishes. `--control-check` adds two visits with the same input and noise seed. One remains still, the other turns. The harness compares thumbnails at matching media times and reports the turn's decoded input sequence. Network timing can shift when the GPU samples a key. A deterministic test at the model's chunk boundary and visual review establish whether the world followed the intended turn.

The proposed entry threshold is a 20% lower median first-frame time across ten complete warm pairs. Review the paired values, first-attempt success, cadence, freezes and the matched cost window. GPU encoder time and client entry time measure different work. A small lab study does not establish a production tail-latency target.

## Measure the cost of frame IDs

Use the same private preview URL and invite as the browser benchmark. Install Playwright using the instructions above. Run the following against each browser revision you want to compare.

```sh
node preview/tests/marker-overhead.mjs --channel chrome --out marker-overhead.json
```

The script opens Pine heath with noise seed 42. It excludes one warm-up visit, then alternates four pairs of visits with measurement off and on. Each visit observes about twelve seconds of playback, including a 1.5-second right turn. The script times the app’s existing canvas draw and read operations, counts displayed frames and records the latest marked input. Close other tabs running the preview during the test. Use the per-visit frame rate and number of reads when comparing revisions. A single read is a synchronous browser operation and its cost varies with the device, browser and video decoder.
