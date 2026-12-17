// server.js
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const {
  securityHeaders,
  requestLoggerAndMetrics,
  renderPrometheusMetrics,
  createRateLimiter,
} = require("./middleware/observability");

dotenv.config(); // Load .env variables

const app = express();

// Middleware
app.use(securityHeaders);
app.use(requestLoggerAndMetrics);
app.use(express.json());
app.use(cors());

// Database connection
require("./config/db");

// Routes
app.use("/api/users", createRateLimiter({ maxRequests: 40, windowMs: 60_000 }), require("./routes/userRoutes"));
app.use("/api/appliances", require("./routes/applianceRoutes"));
app.use("/api/usage", require("./routes/usageRoutes"));
app.use("/api/forecasts", require("./routes/forecastRoutes"));
app.use("/api/bills", require("./routes/billRoutes"));
app.use("/api/python", require("./routes/python"));
app.use("/datasets", require("./routes/datasetRoutes"));
app.use("/api/reports", require("./routes/usageRoutes"));
app.use("/api/user-appliances", require("./routes/UserApplianceRoutes")); 
app.use("/api/user-recommendations", require("./routes/userRecommendation"));
app.use("/api/forecast", require("./routes/forecastRoutes"));

// Health, observability & OpenAPI routes
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "wattwise-api" });
});

app.get("/api/version", (_req, res) => {
  res.json({
    service: "wattwise-api",
    version: "1.2.0",
    git_sha: process.env.GIT_SHA || "dev",
  });
});

app.get("/metrics", (_req, res) => {
  res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  res.send(renderPrometheusMetrics());
});

app.get("/api/openapi.json", (_req, res) => {
  res.json({
    openapi: "3.0.3",
    info: { title: "WattWise API", version: "1.2.0" },
    paths: {
      "/health": { get: { summary: "Service health probe" } },
      "/metrics": { get: { summary: "Prometheus metrics exposition" } },
      "/api/python/predict-usage": { post: { summary: "Predict monthly kWh & LKR bill" } },
      "/api/python/recommend-budget": { post: { summary: "Optimize appliance hours for LKR budget" } },
      "/api/python/simulate-tariff": { post: { summary: "Simulate 2025 CEB tariff reduction savings" } },
    },
  });
});

app.get("/", (req, res) => {
  res.send("Backend server is running");
});

// Server listen
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});