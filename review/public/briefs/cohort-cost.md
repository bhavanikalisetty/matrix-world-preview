# Replay a preview cohort’s GPU costs

Suggested owners: Serverless metering, analytics and capacity planning. Status: product proposal.

## Reproduce

On one private app record a busy period, idle countdown, teardown and new cold start. Read the app owner’s Serverless usage for the whole window. Record the visitor’s playable intervals separately. The stock example’s frame billing and the playground estimate use a different boundary from the owner’s complete GPU lifecycle.

## Implementation

- Start with one app and one GPU type. Map metered setup, active and idle intervals to app, revision, runner and observation window. Record shared and unattributed cost explicitly. Reconcile the sum with owner usage within declared ingestion delay and currency rounding.
- Count a playable interval after first displayed generated frame and usable controls until departure, terminal failure or model exhaustion. Account for time with a stalled/hidden browser according to a stated policy. Display successful minutes, failures, abandonment and capacity rejection beside the bill.
- Replay the same ordered arrivals and session lengths against 60s and 300s idle tails. Declare GPU rate, setup distribution, queue rules, concurrency, lead time and availability assumptions. Use actual pilot arrivals where permitted. Label simulations and keep them distinct from measured cost.
- Handle simultaneous visitors, sparse arrivals, incomplete sessions and an observation window with zero successful minutes. Report the numerator and denominator when a ratio is undefined. Provide one rollback flag for the dashboard view.

## Acceptance

Test a 30s, 180s and 420s interarrival gap. At $0.00125/s and 306.88s setup, the 180s example costs approximately $0.46 for a 60s idle policy and $0.23 for a 300s policy before active play or termination. At 420s both are cold and the long tail costs $0.30 extra. Metered values remain authoritative.

For a pilot, compare total GPU cost per playable minute, opens meeting the agreed entry deadline and idle seconds per activated visitor. Choose a policy with the customer after inspecting both sparse and bursty cohorts.
