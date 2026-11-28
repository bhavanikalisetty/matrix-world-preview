import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import handler from "../api/gateway.mjs";

test("the gateway authenticates the viewer, prepares the runner, and gates signaling", async () => {
  Object.assign(process.env, {
    FAL_KEY: "test-key",
    PREVIEW_INVITE: "test-invite",
    PREVIEW_SECRET: "test-signing-key",
  });
  const original = global.fetch;
  const jar = new Map();
  let job = "",
    phase = "preparing",
    queueStatus = "IN_QUEUE",
    submissions = 0,
    upstreamSignals = 0;
  global.fetch = async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : {};
    assert.equal(options.headers.Authorization, "Key test-key");
    if (url.includes("world-preview-admission")) {
      if (body.op === "enter" && !job)
        return Response.json({ state: "submit" });
      if (body.op === "attach") job = body.value;
      if (body.op === "ready") phase = "ready";
      return Response.json({ state: phase, job });
    }
    if (url.endsWith("/ready")) {
      submissions++;
      return Response.json({ request_id: "fixture-00001" });
    }
    if (url.endsWith("/status")) return Response.json({ status: queueStatus });
    if (url.endsWith("/requests/fixture-00001"))
      return Response.json({ ready: true });
    if (url === "https://wma.fal.run/session") {
      upstreamSignals++;
      return Response.json({
        session_id: "session-000001",
        type: "answer",
        sdp: "fixture",
      });
    }
    throw Error("Unexpected destination " + url);
  };
  async function call(route, method, body = {}, extra = {}) {
    const req = {
      method,
      body,
      query: { route },
      headers: {
        host: "world.example",
        origin: "https://world.example",
        cookie: Array.from(jar, ([k, v]) => k + "=" + v).join("; "),
        ...extra,
      },
    };
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      setHeader(name, value) {
        if (name === "Set-Cookie")
          for (const c of value) {
            let [k, v] = c.split(";")[0].split("=");
            jar.set(k, v);
          }
      },
      status(n) {
        this.statusCode = n;
        return this;
      },
      json(value) {
        this.value = value;
        return this;
      },
    });
    await handler(req, res);
    return res;
  }
  try {
    assert.equal((await call("config", "GET")).value.requiresInvite, true);
    assert.equal(
      (await call("admit", "POST", { attemptId: "attempt-123" })).statusCode,
      401,
    );
    await call("login", "POST", { code: "test-invite" });
    assert.equal((await call("config", "GET")).value.requiresInvite, false);
    assert.equal(
      (
        await call(
          "admit",
          "POST",
          { attemptId: "attempt-123" },
          { origin: "https://another.example" },
        )
      ).statusCode,
      403,
    );
    assert.equal(
      (await call("admit", "POST", { attemptId: "attempt-123" })).value.state,
      "preparing",
    );
    await call("admit", "POST", { attemptId: "attempt-123" });
    assert.equal(submissions, 1);
    assert.deepEqual((await call("ready", "GET")).value, {
      state: "preparing",
      check: "queued",
    });
    queueStatus = "IN_PROGRESS";
    assert.deepEqual((await call("ready", "GET")).value, {
      state: "preparing",
      check: "running",
    });
    queueStatus = "COMPLETED";
    assert.equal((await call("ready", "GET")).value.state, "ready");
    assert.equal(
      (
        await call(
          "fal/proxy",
          "POST",
          { app_id: "other/app" },
          { "x-fal-target-url": "https://wma.fal.run/session" },
        )
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await call(
          "fal/proxy",
          "POST",
          {},
          { "x-fal-target-url": "https://other.example/" },
        )
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await call(
          "fal/proxy",
          "POST",
          { app_id: "bhavanikalisetty/matrix-world-preview" },
          { "x-fal-target-url": "https://wma.fal.run/session" },
        )
      ).statusCode,
      200,
    );
    assert.equal(upstreamSignals, 1);
  } finally {
    global.fetch = original;
  }
});
