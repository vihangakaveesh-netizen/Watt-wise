const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function close(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}

test("POST /api/python/simulate-tariff forwards to ML service /simulate-tariff", async (t) => {
  let received = null;
  const upstream = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      received = { method: req.method, url: req.url, body: JSON.parse(body || "{}") };
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          baseline_kwh: 150,
          baseline_bill_lkr: 4600,
          scenarios: [{ reduction_percent: 20, projected_kwh: 120, projected_bill_lkr: 3000 }],
        })
      );
    });
  });
  const upstreamPort = await listen(upstream);
  t.after(() => close(upstream));

  const previous = process.env.ML_SERVICE_URL;
  process.env.ML_SERVICE_URL = `http://127.0.0.1:${upstreamPort}/`;
  const routePath = require.resolve("../src/routes/python");
  delete require.cache[routePath];
  const pythonRouter = require(routePath);
  t.after(() => {
    delete require.cache[routePath];
    if (previous === undefined) delete process.env.ML_SERVICE_URL;
    else process.env.ML_SERVICE_URL = previous;
  });

  const app = express();
  app.use(express.json());
  app.use("/api/python", pythonRouter);
  const apiServer = http.createServer(app);
  const apiPort = await listen(apiServer);
  t.after(() => close(apiServer));

  const payload = { current_kwh: 150, reduction_percents: [10, 20, 30] };
  const res = await fetch(`http://127.0.0.1:${apiPort}/api/python/simulate-tariff`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.baseline_bill_lkr, 4600);
  assert.equal(received.method, "POST");
  assert.equal(received.url, "/simulate-tariff");
  assert.deepEqual(received.body, payload);
});

test("POST /api/python/simulate-tariff returns 500 when ML service is unreachable", async (t) => {
  // Reserve a port, then free it so nothing is listening there.
  const placeholder = http.createServer();
  const deadPort = await listen(placeholder);
  await close(placeholder);

  const previous = process.env.ML_SERVICE_URL;
  process.env.ML_SERVICE_URL = `http://127.0.0.1:${deadPort}`;
  const routePath = require.resolve("../src/routes/python");
  delete require.cache[routePath];
  const pythonRouter = require(routePath);
  t.after(() => {
    delete require.cache[routePath];
    if (previous === undefined) delete process.env.ML_SERVICE_URL;
    else process.env.ML_SERVICE_URL = previous;
  });

  const app = express();
  app.use(express.json());
  app.use("/api/python", pythonRouter);
  const apiServer = http.createServer(app);
  const apiPort = await listen(apiServer);
  t.after(() => close(apiServer));

  const originalError = console.error;
  console.error = () => {};
  t.after(() => {
    console.error = originalError;
  });

  const res = await fetch(`http://127.0.0.1:${apiPort}/api/python/simulate-tariff`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ current_kwh: 150 }),
  });

  assert.equal(res.status, 500);
  const data = await res.json();
  assert.equal(data.error, "Tariff simulator error");
});
