# WattWise

A household electricity management platform for Sri Lanka. Users record appliances and usage, get monthly kWh forecasts and 2025 tariff bill estimates, and receive budget optimization recommendations.

## Architecture

```
frontend-wattwise (React 19 + Vite, Vercel)
        │  VITE_API_URL
        ▼
backend-wattwise  (Express 5 + MongoDB Atlas, Render)
        │  ML_SERVICE_URL
        ▼
ml-service        (FastAPI + Random Forest + Optimizer, Render / K8s)
```

- `frontend-wattwise/` — React 19 + Vite UI with Recharts analytics, env-driven `API_URL` (`src/config.js`), and `vercel.json`.
- `backend-wattwise/` — Express 5 REST API (`/health`, JWT auth, Mongoose models, ML proxy).
- `backend-wattwise/src/services/ml_service.py` — Consolidated FastAPI ML service exposing `/health`, `/predict-usage`, and `/recommend-budget` (`/docs` Swagger UI).
- `k8s/` — Kubernetes manifests (`Namespace`, `ConfigMap`, `Deployments` with readiness/liveness probes, `Services`, and `HorizontalPodAutoscaler`).

## Quick Start (Docker Compose)

```bash
docker compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/health`
- ML Service Swagger Docs: `http://localhost:8001/docs`

## Free Cloud Deployment (Vercel + Render + MongoDB Atlas)

1. **MongoDB Atlas (Free M0):** Create a cluster and copy `MONGO_URI`.
2. **Render (Free Docker Blueprint):** Deploy `render.yaml` (`wattwise-ml` + `wattwise-api`). Set `MONGO_URI` and `ML_SERVICE_URL` on `wattwise-api`.
3. **Vercel (Hobby Free):** Import `frontend-wattwise/` and set `VITE_API_URL` to your `wattwise-api` Render URL.
