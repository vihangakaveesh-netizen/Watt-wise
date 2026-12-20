# WattWise Architecture

WattWise is a household electricity platform for Sri Lanka. Users record appliances, get monthly kWh and bill forecasts from a Random Forest model, simulate 2025 CEB tariff savings, and receive budget-based daily-hour recommendations. Admins see cross-household reports and export them to Power BI.

## System Diagram

```mermaid
flowchart LR
    subgraph Client["Browser"]
        UI["React 19 + Vite SPA<br/>frontend-wattwise<br/>(light/dark design system, Recharts)"]
        CSV["Power BI CSV<br/>(client-side export)"]
    end

    subgraph Vercel["Vercel (static hosting)"]
        STATIC["dist/ + vercel.json<br/>SPA rewrites"]
    end

    subgraph Render["Render free tier / Kubernetes (k8s/)"]
        API["Express 5 API<br/>backend-wattwise<br/>JWT auth, /health, /metrics"]
        ML["FastAPI ML service<br/>ml_service.py<br/>Random Forest + tariff + optimizer"]
    end

    DB[("MongoDB Atlas M0<br/>users, user appliances,<br/>forecasts, recommendations")]
    PBI["Power BI Desktop"]

    STATIC -->|serves| UI
    UI -->|"HTTPS JSON (VITE_API_URL)"| API
    API -->|"/api/python/* proxy (ML_SERVICE_URL)"| ML
    API -->|Mongoose| DB
    UI -->|"Export Power BI CSV"| CSV
    CSV -->|"Get Data > Text/CSV"| PBI
```

### Kubernetes topology (`k8s/`)

```mermaid
flowchart TB
    subgraph NS["Namespace: wattwise"]
        CM["ConfigMap<br/>ML_SERVICE_URL, PORT"]
        subgraph APIDEP["Deployment: wattwise-api"]
            APIPOD["Pod: Express<br/>readiness + liveness on /health"]
        end
        subgraph MLDEP["Deployment: wattwise-ml"]
            MLPOD["Pod: FastAPI<br/>readiness + liveness on /health"]
        end
        APISVC["Service: wattwise-api"]
        MLSVC["Service: wattwise-ml"]
        HPA["HorizontalPodAutoscaler<br/>(CPU based)"]
    end

    CM --> APIPOD
    APISVC --> APIPOD
    APIPOD -->|ClusterIP| MLSVC
    MLSVC --> MLPOD
    HPA -.scales.-> APIDEP
    HPA -.scales.-> MLDEP
    APIPOD --> ATLAS[("MongoDB Atlas")]
```

## Request Flows

| Flow | Path |
|---|---|
| Login (incl. 1-click demo) | `LoginPage.jsx` → `POST /api/users/login` → JWT stored in `localStorage` → role-based redirect |
| Usage forecast | `UsageQuestionnaire.jsx` → `POST /api/python/predict-usage` → FastAPI `/predict-usage` → `POST /api/forecast` (MongoDB) |
| Budget recommendations | `BudgetSetter.jsx` → `POST /api/python/recommend-budget` → `POST /api/user-recommendations` |
| Tariff what-if | `TariffSimulatorCard.jsx` → `POST /api/python/simulate-tariff` (debounced, abortable) |
| Admin reports | `ReportGenerator.jsx` → `GET /api/user-appliances/user-appliances` + `GET /api/forecasts` → charts + Power BI CSV |
| Observability | `GET /health` (both services), `GET /metrics` (Prometheus text), `GET /api/version`, `GET /api/openapi.json` |

## Power BI Export Format

`Export Power BI CSV` on the Reports page builds a single tidy CSV in the browser (`src/utils/powerBiExport.js`). No new backend endpoint is involved; it reuses the data the page already loaded.

| `record_type` | One row per | Key columns |
|---|---|---|
| `appliance_usage` | user appliance | `user_id`, `city`, `appliance`, `hours_per_day` |
| `monthly_forecast` | forecast horizon (`this_month`, `next_month`) | `period` (YYYY-MM), `predicted_kwh`, `predicted_bill_lkr`, `model_version` |
| `tariff_breakdown` | CEB block used by a `this_month` forecast, plus one `Fixed charge` row | `tariff_block`, `block_kwh`, `rate_lkr_per_kwh`, `energy_cost_lkr`, `fixed_charge_lkr` |

The block maths in `src/utils/cebTariff.js` mirrors `compute_bill_lkr()` in `ml_service.py`. Text cells beginning with `= + - @` are prefixed with `'` to block spreadsheet formula injection, and the file is UTF-8 with BOM.

---

## Architecture Decision Records

### ADR-001: Separate Express API and FastAPI ML service

- **Status:** Accepted
- **Context:** The product needs JWT auth, CRUD on MongoDB, and Python-only ML (scikit-learn Random Forest, pandas feature building, an iterative budget optimizer).
- **Decision:** Keep two services. Express 5 owns auth, persistence and the public API. FastAPI owns model inference and tariff maths. Express proxies `/api/python/*` to `ML_SERVICE_URL`.
- **Consequences:** The frontend talks to one origin (`VITE_API_URL`) and never needs to know where the ML service runs. The ML service can be scaled or redeployed on its own, and its model file loads once at startup. The cost is one extra network hop and two services to monitor, which `/health` on both and the `/metrics` endpoint cover.

### ADR-002: MongoDB Atlas as the system of record

- **Status:** Accepted
- **Context:** Forecast documents embed nested prediction objects (`this_month`, `next_month`) whose shape follows the ML response. Hosting must stay free.
- **Decision:** Use MongoDB via Mongoose, hosted on Atlas M0 in production and `mongo:7` in `docker-compose.yml` locally.
- **Consequences:** ML responses are stored as-is without schema migrations. Cross-household aggregation is done in the API or the client today; heavier analytics are pushed to Power BI through the CSV export instead of adding a warehouse.

### ADR-003: Free-tier PaaS for production, Kubernetes manifests as the portable target

- **Status:** Accepted
- **Context:** The live demo must cost $0, but the project should also show container orchestration skills.
- **Decision:** Deploy the SPA to Vercel and both services to Render via `render.yaml` (Docker runtime, `/health` checks). Keep `k8s/` manifests (Namespace, ConfigMap, Deployments with readiness/liveness probes, Services, HPA) that run the same images on any cluster. AWS Terraform (ECS Fargate) is planned as a reference blueprint.
- **Consequences:** Render free instances sleep, so the first request can take 30+ seconds; the UI shows loading and "API may be waking up" states. The same Dockerfiles are built in CI, so all three targets stay in sync.

### ADR-004: Client-side design system and Power BI export without new dependencies

- **Status:** Accepted
- **Context:** Pages had diverged styles, and page CSS leaked global `h1`, `button` and `form` rules into other pages. Admins also needed data in Power BI.
- **Decision:** Define one token-based design system in `src/index.css` (CSS custom properties for light and dark themes, `ww-` prefixed cards, stats, forms, buttons, tables, alerts). Page CSS is scoped to page classes. The theme follows the OS preference, can be toggled from the navbar, and is saved in `localStorage`. The Power BI CSV is generated in the browser with plain JS and a Blob download.
- **Consequences:** No UI framework or CSV library is added to the bundle. Dark mode works by swapping tokens, so new components get it for free if they use the tokens. Exports contain only data the logged-in admin can already see, and the server does no extra work. Very large datasets would be better served by a streaming server-side export endpoint later.
