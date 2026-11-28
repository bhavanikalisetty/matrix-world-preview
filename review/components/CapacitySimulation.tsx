"use client";

import { useState } from "react";

const gpuPerSecond = 0.00125;
const coldSetup = 306.88;
const visits = 100;

function simulate(shortGaps: number, idleSeconds: number) {
  let seconds = 0;
  let cold = 0;
  for (const [gap, count] of [
    [180, shortGaps],
    [420, visits - shortGaps],
  ]) {
    const needsSetup = gap > idleSeconds;
    if (needsSetup) cold += count;
    seconds +=
      count * (Math.min(gap, idleSeconds) + (needsSetup ? coldSetup : 0) + 60);
  }
  return {
    cost: seconds * gpuPerSecond,
    cold,
    wait: (cold * coldSetup) / visits,
  };
}

export default function CapacitySimulation() {
  const [shortGaps, setShortGaps] = useState(75);
  const policies = [simulate(shortGaps, 60), simulate(shortGaps, 300)];
  const savings = policies[0].cost - policies[1].cost;
  return (
    <section className="simulation" aria-labelledby="sim-title">
      <h2 id="sim-title">Replay 100 one-minute visits</h2>
      <p>
        Move the slider to change how often a player arrives three minutes after
        the last one leaves. The other players arrive after seven minutes.
      </p>
      <label htmlFor="arrivals">
        Visits after a three-minute gap{" "}
        <output htmlFor="arrivals">{shortGaps} of 100</output>
      </label>
      <input
        id="arrivals"
        type="range"
        min="0"
        max="100"
        value={shortGaps}
        onChange={(e) => setShortGaps(Number(e.target.value))}
      />
      <div className="scroll-table">
        <table>
          <caption>Simulated results · one H100</caption>
          <thead>
            <tr>
              <th>Keep GPU warm</th>
              <th>GPU cost</th>
              <th>Cold starts</th>
              <th>Mean wait for setup</th>
            </tr>
          </thead>
          <tbody>
            {policies.map((p, i) => (
              <tr key={i}>
                <th>{i ? "5 minutes" : "1 minute"}</th>
                <td>${p.cost.toFixed(2)}</td>
                <td>{p.cold}</td>
                <td>{p.wait.toFixed(0)} s</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sim-result" aria-live="polite">
        The {savings >= 0 ? "five-minute" : "one-minute"} timeout saves{" "}
        <b>${Math.abs(savings).toFixed(2)}</b> across these 100 playable
        minutes.
      </p>
      <details>
        <summary>Assumptions and calculation</summary>
        <p>
          Each visit follows a completed session on one H100 at $4.50/hour. Each
          cold start takes 306.88 seconds, measured in one stock boot. Cost
          includes billed idle time before each arrival, cold setup when the
          timeout expires and 60 seconds of play. Each player waits and
          completes the session. The mean wait covers GPU setup only. The model
          excludes initial provisioning before the preceding session, the final
          idle tail, teardown, CPU, transport, queues and abandonment.
        </p>
        <p>
          At 57 or more three-minute gaps per 100 visits, the five-minute
          timeout costs less under these assumptions. With 56, the one-minute
          timeout still costs less.
        </p>
      </details>
    </section>
  );
}
