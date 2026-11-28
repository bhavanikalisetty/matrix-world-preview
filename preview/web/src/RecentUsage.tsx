import { useEffect, useState } from "react";

type Charge = { usd: number; seconds: number };
type Usage = { start: number; end: number; gpu: Charge; admission: Charge };
type Reading = {
  minutes: number;
  endAt: number | null;
  data?: Usage;
  failed?: boolean;
};
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

function dollars(amount: number) {
  return "$" + amount.toFixed(4);
}

export function RecentUsage({ visitEnd }: { visitEnd: number | null }) {
  const [throughNow, setThroughNow] = useState(false);
  const endAt = throughNow ? null : visitEnd;
  const [minutes, setMinutes] = useState(5);
  const [reading, setReading] = useState<Reading | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      const query = new URLSearchParams({ minutes: String(minutes) });
      if (endAt !== null) query.set("end", String(endAt));
      try {
        const response = await fetch("/api/usage?" + query, {
          signal: controller.signal,
        });
        if (!response.ok) throw Error("Usage unavailable");
        const data: Usage = await response.json();
        if (!controller.signal.aborted) setReading({ minutes, endAt, data });
      } catch {
        if (!controller.signal.aborted)
          setReading((previous) => ({
            minutes,
            endAt,
            failed: true,
            data:
              previous?.minutes === minutes && previous.endAt === endAt
                ? previous.data
                : undefined,
          }));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const timer = window.setTimeout(load, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [minutes, endAt, refresh]);

  useEffect(() => {
    const update = () => {
      if (!document.hidden) setRefresh((n) => n + 1);
    };
    const timer = window.setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const selection =
    reading?.minutes === minutes && reading.endAt === endAt ? reading : null;
  const data = selection?.data;
  const displayEnd = data?.end ?? endAt;
  return (
    <section className="recent-usage" aria-labelledby="recent-usage-title">
      <div className="usage-heading">
        <div>
          <h3 id="recent-usage-title">Demo serving cost</h3>
          <p>Posted usage for the GPU and admission service</p>
        </div>
        <strong className="cost-amount">
          {data ? dollars(data.gpu.usd + data.admission.usd) : "—"}
        </strong>
      </div>
      {visitEnd !== null && (
        <div
          className="window-anchor"
          role="group"
          aria-label="End of cost window"
        >
          <button
            type="button"
            aria-pressed={!throughNow}
            onClick={() => setThroughNow(false)}
          >
            Through exit
          </button>
          <button
            type="button"
            aria-pressed={throughNow}
            onClick={() => setThroughNow(true)}
          >
            Through now
          </button>
        </div>
      )}
      <div className="usage-window">
        <div>
          <label htmlFor="cost-window">
            Last {minutes} {minutes === 1 ? "minute" : "minutes"}
          </label>
          <input
            id="cost-window"
            type="range"
            min="1"
            max="30"
            step="1"
            value={minutes}
            aria-valuetext={minutes + (minutes === 1 ? " minute" : " minutes")}
            onChange={(e) => setMinutes(Number(e.target.value))}
          />
          <small className="window-limits">
            <span>1 min</span>
            <span>30 min</span>
          </small>
        </div>
        <dl className="usage-lines">
          <div>
            <dt>GPU</dt>
            <dd>{data ? dollars(data.gpu.usd) : "—"}</dd>
          </div>
          <div>
            <dt>Admission CPU</dt>
            <dd>{data ? dollars(data.admission.usd) : "—"}</dd>
          </div>
        </dl>
      </div>
      <div className="usage-foot">
        <p>
          {selection?.failed && !data
            ? "Couldn’t load usage. Try refreshing."
            : displayEnd === null
              ? "Loading usage…"
              : clock.format(displayEnd - minutes * 60000) +
                " to " +
                clock.format(displayEnd) +
                (endAt !== null ? " · Ends with your visit" : "")}
          {data && (
            <small>
              {selection?.failed
                ? "Showing the last reading. Refresh to try again."
                : data.gpu.seconds + data.admission.seconds === 0
                  ? "No usage posted for this window yet."
                  : "Includes billed startup and idle time. Recent charges can take time to appear."}
            </small>
          )}
        </p>
        <button
          type="button"
          className="text-button"
          onClick={() => setRefresh((n) => n + 1)}
          disabled={loading}
        >
          Refresh usage
        </button>
      </div>
    </section>
  );
}
