# WattWise

**Household electricity planner for Sri Lanka: forecast monthly kWh, estimate the bill under the 2025 CEB tariff, and get appliance-hour recommendations that fit a budget.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-Recharts-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-ML_service-009688?logo=fastapi&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-Random_Forest-F7931E?logo=scikitlearn&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas_M0-47A248?logo=mongodb&logoColor=white)
![Kubernetes](https://img.shields.io/badge/Kubernetes-manifests_+_HPA-326CE5?logo=kubernetes&logoColor=white)
![Terraform](https://img.shields.io/badge/IaC-Terraform_AWS-7B42BC?logo=terraform&logoColor=white)

> **Live Demo:** Deploying Soon (Vercel + 2 Render services + MongoDB Atlas). Both free Render services sleep when idle, so the first request may take about 30 seconds.

## 1-Click Demo / Quick Evaluation

The login page shows a **1-Click Demo User Sign-In** button when `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` are set at build time.

| Account | Email | Password | How it is created |
|---|---|---|---|
| Demo user | `demo@wattwise.app` (`DEMO_USER_EMAIL`) | Set via `DEMO_USER_PASSWORD` (8+ chars) | `cd backend-wattwise && npm run seed:demo` |

The demo password is chosen by whoever deploys and is not committed. The frontend values must match the seeded account, and they are bundled into public JS, so use a demo-only account.

**15-second tour:** Demo sign-in → usage questionnaire (pick appliances and hours) → this-month and next-month kWh + LKR forecast → **Tariff Simulator** (10/20/30% reduction savings) → **Budget** (enter an LKR target and get recommended daily hours). Admins can download a Power BI CSV from **Reports → Export Power BI CSV**.

## Architecture

```mermaid
flowchart LR
    UI["React 19 + Vite SPA<br/>frontend-wattwise (Vercel)<br/>light/dark, Recharts"]
    API["Express 5 API<br/>backend-wattwise (Render)<br/>JWT, rate limit, /metrics"]
    ML["FastAPI ML service<br/>ml_service.py (Render)<br/>Random Forest, tariff, optimizer"]
    DB[("MongoDB Atlas M0<br/>users, appliances,<br/>forecasts, recommendations")]
    PBI["Power BI Desktop"]
    subgraph Portable["Portable targets"]
        K8S["k8s/: Deployments, probes,<br/>Services, HPA"]
        TF["infra/terraform: ECS Fargate,<br/>ALB, Cloud Map (reference)"]
    end
    UI -->|"HTTPS JSON (VITE_API_URL)"| API
    API -->|"/api/python/* proxy (ML_SERVICE_URL)"| ML
    API -->|Mongoose| DB
    UI -->|client-side CSV export| PBI
```

More diagrams and ADRs: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Key Engineering Decisions & Trade-offs

- **Honest note on training data: the appliance inventory is synthetic.** `datasets/household_monthly_estimates.csv` has household size, month, rainy days, holidays and monthly kWh, but no per-household appliance list. `src/services/train.py` synthesises one with a seeded RNG and calibrates usage hours to the reported kWh with log-normal noise. The model is therefore a demonstration of the pipeline, not a validated forecaster for real homes.
- **The model does not beat its physics baseline.** From `ml-models/metrics.json` (seed 42, 300 test rows): Random Forest test R² **0.854** (RMSE 28.8 kWh) vs. the raw physics estimate R² **0.856** (RMSE 28.7 kWh). `physics_kwh` carries 92.5% of feature importance. Publishing this comparison was a deliberate choice; the next step is real metered data, not a bigger model.
- **Two services instead of one.** Express owns auth, persistence and the public API; FastAPI owns Python-only ML and tariff maths. The frontend sees one origin, and the ML service scales or redeploys on its own. The cost is an extra network hop and two cold starts on free tiers.
- **Reproducible retraining without overwriting production.** `train.py` writes to `rf_energy_model.retrained.pkl` and `metrics.json` by default; replacing `rf_energy_model.pkl` requires an explicit `--model-out`.
- **Free PaaS live, Kubernetes and Terraform as portable targets.** Render runs the demo at $0. `k8s/` (readiness/liveness probes, HPA) and `infra/terraform/` (reference AWS blueprint, not applied) run the same Docker images.

## Local Quick Start

```bash
docker compose up --build
# Frontend:          http://localhost:5173
# API health:        http://localhost:5000/health
# ML Swagger docs:   http://localhost:8001/docs
```

To enable the demo button locally, set `DEMO_USER_*` in `backend-wattwise/.env`, run `npm run seed:demo` in `backend-wattwise/`, and set the matching `VITE_DEMO_*` in `frontend-wattwise/.env`.

## API & Observability Endpoints

| Service | Endpoint | Purpose |
|---|---|---|
| API | `GET /health` | Liveness (Render, k8s probes, portfolio-hub) |
| API | `GET /metrics` | Prometheus text exposition |
| API | `GET /api/version` | Version and `GIT_SHA` |
| API | `GET /api/openapi.json` | OpenAPI 3.0 summary |
| API | `POST /api/python/predict-usage`, `/recommend-budget`, `/simulate-tariff` | Proxied ML calls |
| ML | `GET /health`, `GET /docs` | Liveness and Swagger UI |

## Tests

```bash
cd backend-wattwise && npm test                 # observability + ML proxy (node:test)
cd backend-wattwise && python src/services/train.py   # retrain, writes metrics.json
cd frontend-wattwise && npm run build
```

## Free Cloud Deployment

1. **MongoDB Atlas (M0):** create a cluster and copy `MONGO_URI`.
2. **Render:** deploy `render.yaml` (`wattwise-ml` + `wattwise-api`). Set `MONGO_URI` and `ML_SERVICE_URL` on `wattwise-api`.
3. **Vercel:** import `frontend-wattwise/` and set `VITE_API_URL` to the `wattwise-api` URL (plus `VITE_DEMO_*` for the demo button).
