const crypto = require("crypto");

let requestsTotal = 0;
let latencyMsSum = 0;
const requestsByStatus = new Map();

function securityHeaders(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
}

function requestLoggerAndMetrics(req, res, next) {
  const requestId = req.headers["x-request-id"] || crypto.randomBytes(6).toString("hex");
  res.setHeader("X-Request-ID", requestId);
  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const latencyMs = Number(process.hrtime.bigint() - start) / 1e6;
    requestsTotal += 1;
    latencyMsSum += latencyMs;
    requestsByStatus.set(res.statusCode, (requestsByStatus.get(res.statusCode) || 0) + 1);

    if (process.env.NODE_ENV !== "test") {
      console.log(
        JSON.stringify({
          request_id: requestId,
          method: req.method,
          path: req.originalUrl || req.url,
          status_code: res.statusCode,
          latency_ms: Number(latencyMs.toFixed(2)),
        })
      );
    }
  });

  next();
}

function renderPrometheusMetrics() {
  const avgMs = requestsTotal > 0 ? latencyMsSum / requestsTotal : 0;
  const lines = [
    "# HELP wattwise_http_requests_total Total HTTP requests processed",
    "# TYPE wattwise_http_requests_total counter",
    `wattwise_http_requests_total ${requestsTotal}`,
    "# HELP wattwise_http_request_latency_ms_avg Average HTTP request latency in milliseconds",
    "# TYPE wattwise_http_request_latency_ms_avg gauge",
    `wattwise_http_request_latency_ms_avg ${avgMs.toFixed(2)}`,
    "# HELP wattwise_http_requests_by_status Total HTTP requests by status code",
    "# TYPE wattwise_http_requests_by_status counter",
  ];
  for (const [status, count] of Array.from(requestsByStatus.entries()).sort((a, b) => a[0] - b[0])) {
    lines.push(`wattwise_http_requests_by_status{status="${status}"} ${count}`);
  }
  return `${lines.join("\n")}\n`;
}

function createRateLimiter({ maxRequests = 30, windowMs = 60_000 } = {}) {
  const hits = new Map();

  return function rateLimitMiddleware(req, res, next) {
    const ip = (req.headers["x-forwarded-for"] || req.ip || "unknown").toString().split(",")[0].trim();
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (hits.get(ip) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((windowMs - (now - timestamps[0])) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({ error: "Too many requests. Please retry shortly." });
    }

    timestamps.push(now);
    hits.set(ip, timestamps);
    next();
  };
}

module.exports = {
  securityHeaders,
  requestLoggerAndMetrics,
  renderPrometheusMetrics,
  createRateLimiter,
};
