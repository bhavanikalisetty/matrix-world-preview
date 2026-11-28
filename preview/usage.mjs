// Report only the two services behind this demo. Billing access stays on the server.
export async function getDemoUsage(query, apps, key) {
  const now = Date.now();
  const minutes = Number(query.minutes ?? 5);
  const requestedEnd = Number(query.end ?? now);
  if (
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 30 ||
    !Number.isSafeInteger(requestedEnd) ||
    requestedEnd <= 0 ||
    requestedEnd > now + 60_000 ||
    requestedEnd < now - 2 * 86400_000
  ) {
    return {
      status: 400,
      data: { error: "Choose a recent window of 1 to 30 minutes." },
    };
  }
  if (!key)
    return { status: 503, data: { error: "Metered usage is unavailable." } };
  const end = Math.min(now, requestedEnd);
  const start = end - minutes * 60_000;
  const names = apps.map((app) => app.split("/").pop());
  if (names.some((app) => !/^[\w-]+$/.test(app)) || names[0] === names[1])
    throw Error("Invalid demo app names");
  const url = new URL("https://api.fal.ai/v1/serverless/usage");
  url.search = new URLSearchParams({
    app: names.join(","),
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    expand: "summary",
    timeframe: "minute",
    bound_to_timeframe: "false",
  }).toString();
  const response = await fetch(url.toString(), {
    headers: { Authorization: "Key " + key },
    signal: AbortSignal.timeout(9000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Usage request unavailable");
  const body = await response.json();
  if (!Array.isArray(body.summary) || body.has_more)
    throw Error("Incomplete usage summary");
  const totals = names.map(() => ({ seconds: 0, usd: 0 }));
  for (const row of body.summary) {
    const i = names.indexOf(row.app);
    if (i < 0) continue;
    if (
      row.currency !== "USD" ||
      row.unit !== "second" ||
      !Number.isFinite(row.cost_total) ||
      !Number.isFinite(row.quantity)
    )
      throw Error("Unrecognized usage units");
    totals[i].seconds += row.quantity;
    totals[i].usd += row.cost_total;
  }
  return {
    status: 200,
    data: { start, end, gpu: totals[0], admission: totals[1] },
  };
}
