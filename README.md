# WattWise

A household electricity management app for Sri Lanka. Users record their appliances and usage, get a monthly usage forecast and a bill estimate based on the 2025 tariffs, and receive budget recommendations. Admins can view dashboards and generate reports.

## Architecture

```
frontend-wattwise (React + Vite)
          |
backend-wattwise  (Express + MongoDB)  :5000
          |-- energy predictor service (Flask)    :5002   /predict-usage
          '-- budget recommender service (Flask)  :5001   /recommend-budget
```

| Folder | Contents |
|---|---|
| `frontend-wattwise/` | React 19 and Vite UI with user pages (dashboard, appliance entry, usage questionnaire, budget setter, profile), admin pages (dashboard, report generator) and login and register pages. Uses Recharts for charts. |
| `backend-wattwise/` | Express 5 REST API with Mongoose models (users, appliances, usage survey, bills, forecasts, tariffs, recommendations) and JWT auth. |
| `backend-wattwise/src/services/` | Two Flask microservices that serve the ML models: a random forest energy predictor and a budget recommender. Reference data is in `services/datasets/` and trained models in `services/ml-models/`. |
| `datasets/` | Source documents (CEB and PUCSL statistical digests, tariff revisions) and the notebooks used to build the synthetic household dataset and train the models. |

## Prerequisites

- Node.js 18 or later
- Python 3.10 or later
- A MongoDB database (local or Atlas)

## Running locally

### 1. Backend API

```bash
cd backend-wattwise
npm install
cp .env.example .env   # then fill in the values
npm run start          # http://localhost:5000
```

### 2. Python ML services

Run these from `backend-wattwise` in two separate terminals.

```bash
pip install -r requirements.txt
python src/services/energy_predictor_service.py      # port 5002
python src/services/budget_recommender_service.py    # port 5001
```

The Node API calls these services at `http://localhost:5002` and `http://localhost:5001`.

### 3. Frontend

```bash
cd frontend-wattwise
npm install
npm run dev
```

## Environment variables (`backend-wattwise/.env`)

| Name | Purpose |
|---|---|
| `PORT` | API port (default 5000) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret used to sign tokens |

## API overview

| Prefix | Purpose |
|---|---|
| `/api/users` | Register, login, list and fetch users |
| `/api/appliances`, `/api/user-appliances` | Appliance catalogue and each user's appliances |
| `/api/usage` | Usage survey and reports |
| `/api/forecasts` | Forecasts |
| `/api/bills` | Bill estimates |
| `/api/user-recommendations` | Saved budget recommendations |
| `/api/python/predict-usage`, `/api/python/recommend-budget` | Proxies to the Flask ML services |
| `/datasets` | POST routes that load tariff, monthly usage and appliance reference data into MongoDB |

The endpoints were tested with Postman.

## Notes

- The training data is synthetic. It was generated from tariff and statistical sources with the notebooks in `datasets/New folder/`. Treat predictions as estimates.
- `.env` files are not committed. Create your own from the table above.
