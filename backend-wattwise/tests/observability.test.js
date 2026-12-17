const test = require("node:test");
const assert = require("node:assert/strict");
const { createRateLimiter, renderPrometheusMetrics } = require("../src/middleware/observability");

test("rate limiter blocks requests above threshold", () => {
  const limiter = createRateLimiter({ maxRequests: 2, windowMs: 60_000 });
  const req = { headers: {}, ip: "127.0.0.1" };
  let nextCalls = 0;
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return { json: (body) => ({ code, body }) };
    },
  };

  limiter(req, res, () => {
    nextCalls += 1;
  });
  limiter(req, res, () => {
    nextCalls += 1;
  });
  limiter(req, res, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 2);
  assert.equal(res.statusCode, 429);
  assert.ok(res.headers["Retry-After"]);
});

test("renderPrometheusMetrics outputs Prometheus exposition format", () => {
  const out = renderPrometheusMetrics();
  assert.match(out, /# TYPE wattwise_http_requests_total counter/);
  assert.match(out, /# TYPE wattwise_http_request_latency_ms_avg gauge/);
});
