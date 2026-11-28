import usage from "../../../review/public/benchmarks/cohort-cost.json";

export const benchmarkGpuRate =
  usage.items["matrix-world-preview"][0].net_unit_price;

const resources = [
  { label: "H100 GPU", item: usage.items["matrix-world-preview"][0] },
  {
    label: "Session admission CPU",
    item: usage.items["world-preview-admission"][0],
  },
];
const total = resources.reduce((sum, { item }) => sum + item.cost_total, 0);
const minutes = usage.playableSeconds / 60;
const gpuShare = Math.round(
  (100 * usage.items["matrix-world-preview"][0].cost_total) / total,
);
const hourlyRate = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 3,
});
const centsPerMinute = ((100 * total) / minutes).toFixed(1);

export function CostBreakdown() {
  return (
    <details className="serving-cost">
      <summary>
        <span className="cost-label">
          <strong>Cost per playable minute</strong>
          <small>Benchmark · {usage.activated} warm visits</small>
        </span>
        <b className="cost-amount">{centsPerMinute}¢</b>
        <span className="cost-disclosure">
          Cost breakdown <i aria-hidden="true" />
        </span>
      </summary>
      <div className="cost-body">
        <table>
          <caption>GPU time accounted for {gpuShare}% of the cost</caption>
          <thead>
            <tr>
              <th scope="col">Resource</th>
              <th scope="col">Billed time</th>
              <th scope="col">Cost</th>
            </tr>
          </thead>
          <tbody>
            {resources.map(({ label, item }) => (
              <tr key={label}>
                <th scope="row">
                  {label}
                  <small>
                    {hourlyRate.format(item.net_unit_price * 3600)}/hour
                  </small>
                </th>
                <td>{item.quantity} s</td>
                <td>${item.cost_total.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>
                Total serving cost
              </th>
              <td>${total.toFixed(4)}</td>
            </tr>
          </tfoot>
        </table>
        <p>
          We divided ${total.toFixed(4)} in usage by {minutes.toFixed(2)}{" "}
          minutes of playback across all {usage.activated} visits.
        </p>
        <a
          href="https://fal-serverless-wma-recs.vercel.app/appendix/serving-cost/"
          target="_blank"
          rel="noreferrer"
        >
          Usage records and cost simulator
        </a>
      </div>
    </details>
  );
}
