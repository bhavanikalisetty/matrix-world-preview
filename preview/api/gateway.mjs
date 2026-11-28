// Same-origin Vercel gateway. WebRTC media goes directly to the runner or TURN.
import { getDemoUsage } from "../usage.mjs";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const app = process.env.FAL_APP_ID || "bhavanikalisetty/matrix-world-preview";
const admission =
  process.env.FAL_ADMISSION_APP || "bhavanikalisetty/world-preview-admission";
const enabled = () =>
  Boolean(
    process.env.FAL_KEY &&
    process.env.PREVIEW_SECRET &&
    process.env.PREVIEW_INVITE,
  );
const sign = (text) =>
  createHmac("sha256", process.env.PREVIEW_SECRET).update(text).digest("hex");
const equal = (a, b) =>
  typeof a === "string" &&
  typeof b === "string" &&
  a.length === b.length &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
const seal = (value) => value + "." + sign(value);
const read = (value) => {
  if (!value) return "";
  const [payload, mac] = value.split(".");
  return equal(mac, sign(payload)) ? payload : "";
};
const idPattern = /^[a-zA-Z0-9_-]{8,128}$/;
const queue = "https://queue.fal.run/" + app;
const allowed = new Set([
  "https://wma.fal.run/ice",
  "https://wma.fal.run/session",
  "https://wma.fal.run/session/heartbeat",
  "https://fal.run/" + app + "/ice",
]);
const stateCode = (state) =>
  ({ busy: 409, conflict: 409, expired: 410, closed: 410 })[state] || 200;

async function upstream(url, method, body, ms = 45000, abort) {
  const timeout = AbortSignal.timeout(ms);
  return fetch(url, {
    method,
    redirect: "error",
    signal: abort ? AbortSignal.any([timeout, abort]) : timeout,
    headers: {
      Authorization: "Key " + process.env.FAL_KEY,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function seat(op, owner, value = "") {
  const response = await upstream("https://fal.run/" + admission, "POST", {
    op,
    owner,
    value,
  });
  if (!response.ok) throw Error("Admission is temporarily unavailable");
  return response.json();
}
const jobUrl = (id) => {
  if (!idPattern.test(id)) throw Error("Invalid preparation job");
  return queue + "/requests/" + id;
};
async function cancelJob(job) {
  if (job) await upstream(jobUrl(job) + "/cancel", "PUT").catch(() => {});
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Cookie");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const cookies = Object.fromEntries(
    (req.headers.cookie || "").split(";").map((c) => c.trim().split("=")),
  );
  const outCookies = [];
  function cookie(name, value, age) {
    const secure =
      process.env.VERCEL || req.headers["x-forwarded-proto"] === "https";
    outCookies.push(
      name +
        "=" +
        value +
        "; HttpOnly; Path=/; SameSite=Strict; Max-Age=" +
        age +
        (secure ? "; Secure" : ""),
    );
    res.setHeader("Set-Cookie", outCookies);
  }
  const send = (status, obj) => res.status(status).json(obj);
  const route = String(req.query.route || "").replace(/^\/+|\/+$/g, "");
  if (!enabled()) {
    return route === "config"
      ? send(200, { enabled: false, requiresInvite: false, appId: app })
      : send(503, { error: "Live preview is offline." });
  }
  let device = read(cookies.wp_device);
  if (!device) {
    device = randomBytes(18).toString("hex");
    cookie("wp_device", seal(device), 86400);
  }
  const logged =
    equal(
      read(cookies.wp_viewer),
      device + "-" + new Date().toISOString().slice(0, 10),
    ) ||
    equal(
      read(cookies.wp_viewer),
      device + "-" + new Date(Date.now() - 86400000).toISOString().slice(0, 10),
    );
  if (route === "config" && req.method === "GET")
    return send(200, { appId: app, enabled: true, requiresInvite: !logged });
  const origin = req.headers.origin;
  if (
    origin &&
    origin !== "https://" + req.headers.host &&
    origin !== "http://" + req.headers.host
  )
    return send(403, { error: "Open this preview in its own tab." });
  let input;
  try {
    input =
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {};
  } catch {
    return send(400, { error: "Invalid request." });
  }
  if (route === "login" && req.method === "POST") {
    if (!equal(input.code, process.env.PREVIEW_INVITE))
      return send(401, { error: "Check the invite code." });
    cookie(
      "wp_viewer",
      seal(device + "-" + new Date().toISOString().slice(0, 10)),
      86400,
    );
    return send(200, { ok: true });
  }
  if (!logged) return send(401, { error: "Enter your invite code." });
  if (route === "usage" && req.method === "GET") {
    try {
      const { status, data } = await getDemoUsage(
        req.query,
        [app, admission],
        process.env.FAL_USAGE_KEY,
      );
      return send(status, data);
    } catch {
      return send(503, {
        error: "Could not read posted usage. Try again shortly.",
      });
    }
  }
  const attempt = input.attemptId;
  const ticket = read(cookies.wp_ticket);
  const owner =
    typeof attempt === "string" && idPattern.test(attempt)
      ? sign(device + ":" + attempt)
      : ticket;
  if (!owner) return send(400, { error: "Start a new visit." });
  try {
    if (route === "admit" && req.method === "DELETE") {
      const result = await seat("release", owner);
      await cancelJob(result.job);
      if (!ticket || owner === ticket) cookie("wp_ticket", "", 0);
      return send(200, { state: "closed" });
    }
    if (route === "admit" && req.method === "POST") {
      if (!idPattern.test(attempt || ""))
        return send(400, { error: "Invalid visit identifier." });
      let result = await seat("enter", owner);
      if (result.state === "submit") {
        let job;
        try {
          const response = await upstream(queue + "/ready", "POST", {});
          if (!response.ok) throw Error("Could not start the runner");
          job = (await response.json()).request_id;
          if (!idPattern.test(job)) throw Error("Invalid queue response");
          result = await seat("attach", owner, job);
          if (stateCode(result.state) !== 200) await cancelJob(job);
        } catch (err) {
          if (job) await cancelJob(job);
          await seat("release", owner);
          throw err;
        }
      }
      if (stateCode(result.state) !== 200)
        return send(stateCode(result.state), {
          state: result.state,
          error:
            result.state === "busy"
              ? "Another visitor is in the world. Try again shortly."
              : "This visit ended.",
        });
      cookie("wp_ticket", seal(owner), 1500);
      return send(200, { state: result.state, token: attempt });
    }
    if (!ticket) return send(410, { error: "This visit ended." });
    if (route === "ready" && req.method === "GET") {
      let result = await seat("poll", ticket);
      if (result.state === "preparing" && result.job) {
        const url = jobUrl(result.job);
        const response = await upstream(url + "/status", "GET");
        if (!response.ok && response.status !== 202)
          throw Error("Preparation status unavailable");
        const status = (await response.json()).status;
        if (status === "IN_QUEUE" || status === "IN_PROGRESS")
          return send(200, {
            state: "preparing",
            check: status === "IN_QUEUE" ? "queued" : "running",
          });
        if (status === "COMPLETED") {
          const finished = await upstream(url, "GET");
          if (!finished.ok || !(await finished.json()).ready) {
            await seat("release", ticket);
            return send(422, {
              error: "The runner could not prepare. Start a fresh visit.",
            });
          }
          result = await seat("ready", ticket);
        }
      }
      return send(stateCode(result.state), { state: result.state });
    }
    if (route !== "fal/proxy" || req.method !== "POST")
      return send(404, { error: "Unknown route." });
    const target = req.headers["x-fal-target-url"];
    if (!allowed.has(target))
      return send(403, { error: "Endpoint unavailable." });
    const heartbeat = target.endsWith("/heartbeat");
    const signal = target === "https://wma.fal.run/session";
    const appIce = target === "https://fal.run/" + app + "/ice";
    if (!appIce && !heartbeat && input.app_id !== app)
      return send(403, { error: "Unknown app." });
    if (heartbeat && !idPattern.test(input.session_id || ""))
      return send(400, { error: "Invalid session." });
    const access = await seat(
      heartbeat ? "heartbeat" : signal ? "signal" : "poll",
      ticket,
      heartbeat ? input.session_id : "",
    );
    if (access.state !== "ready")
      return send(
        stateCode(access.state) === 200 ? 409 : stateCode(access.state),
        { error: "Start a fresh visit." },
      );
    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.once("close", onClose);
    try {
      const response = await upstream(
        target,
        "POST",
        input,
        55000,
        controller.signal,
      );
      if (!response.ok)
        return send(response.status, {
          error:
            "The bridge could not open this connection. Re-enter the world.",
        });
      const data = await response.json();
      if (signal && data.session_id)
        await seat("bind", ticket, data.session_id);
      return send(200, data);
    } finally {
      res.off("close", onClose);
    }
  } catch (err) {
    // Never include offer SDP, keys, raw input, remote response, or images in logs.
    console.warn("Preview gateway failed", route, err.name);
    if (!res.headersSent)
      return send(503, {
        error: "The preview could not finish this request. Try a fresh visit.",
      });
  }
}
