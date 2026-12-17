import json
import os
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "ml-models" / "rf_energy_model.pkl"
DEFAULT_HOURS_PATH = BASE_DIR / "datasets" / "median_daily_hours_per_appliance .json"

model = joblib.load(MODEL_PATH)

with open(DEFAULT_HOURS_PATH, "r", encoding="utf-8") as f:
    default_daily_hours: dict[str, float] = json.load(f)

appliances_df = pd.read_csv(BASE_DIR / "datasets" / "appliances_sl.csv")
weather_df = pd.read_csv(BASE_DIR / "datasets" / "weather_monthly_sl.csv")
holidays_df = pd.read_csv(BASE_DIR / "datasets" / "holidays_2025_monthly.csv")

appl_table = appliances_df.set_index("appliance").to_dict(orient="index")
weather_map = weather_df.set_index("month").to_dict(orient="index")
holidays_map = holidays_df.set_index("month").to_dict(orient="index")

FEATURE_COLS = [
    "people",
    "num_appliances",
    "physics_kwh",
    "sum_monthly_hours_appliances",
    "month",
    "rainy_days",
    "public_holidays",
]

app = FastAPI(title="WattWise ML Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class UsagePredictRequest(BaseModel):
    people: int = Field(default=1, ge=1)
    month: int = Field(default=1, ge=1, le=12)
    appliances: list[str] = Field(default_factory=list)
    hours_per_day: dict[str, float] = Field(default_factory=dict)


class BudgetRecommendRequest(BaseModel):
    people: int = Field(ge=1)
    month: int = Field(ge=1, le=12)
    appliances: list[str] = Field(min_length=1)
    budget_lkr: float = Field(gt=0)


class TariffSimulateRequest(BaseModel):
    current_kwh: float = Field(gt=0)
    reduction_percents: list[int] = Field(default_factory=lambda: [10, 20, 30])


def compute_bill_lkr(kwh: float) -> float:
    """Compute Sri Lanka 2025 progressive domestic block tariff bill in LKR."""
    if kwh <= 0:
        return 75.0
    blocks = [
        (0, 30, 4.0, 75.0),
        (30, 60, 6.0, 200.0),
        (60, 90, 14.0, 400.0),
        (90, 120, 20.0, 1000.0),
        (120, 180, 33.0, 1500.0),
        (180, float("inf"), 52.0, 2000.0),
    ]
    energy_cost = 0.0
    fixed_charge = 75.0
    for low, high, rate, fixed in blocks:
        if kwh > low:
            used = min(kwh, high) - low if high != float("inf") else kwh - low
            energy_cost += used * rate
            fixed_charge = fixed
    return round(energy_cost + fixed_charge, 2)


def build_feature_from_input(user_input: dict[str, Any], month_override: int | None = None) -> dict[str, Any]:
    people = int(user_input.get("people", 1))
    month = int(month_override) if month_override is not None else int(user_input.get("month", 1))
    appliances = list(user_input.get("appliances", []))
    hours_per_day = user_input.get("hours_per_day", {})

    monthly_power_time_wh = 0.0
    monthly_standby_wh = 0.0
    sum_monthly_hours = 0.0

    for app_name in appliances:
        if app_name not in appl_table:
            continue
        typ = float(appl_table[app_name]["typical_w"])
        standby = float(appl_table[app_name].get("standby_w", 0.0))
        hpd = float(hours_per_day.get(app_name, default_daily_hours.get(app_name, 0.5)))
        monthly_hours = hpd * 30.0
        monthly_power_time_wh += typ * monthly_hours
        monthly_standby_wh += standby * 30.0 * 24.0
        sum_monthly_hours += monthly_hours

    physics_kwh = (monthly_power_time_wh + monthly_standby_wh) / 1000.0
    num_appliances = len(appliances)
    rainy_days = int(weather_map.get(month, {}).get("rainy_days", 8))
    public_holidays = int(holidays_map.get(month, {}).get("public_holidays", 1))

    return {
        "people": people,
        "num_appliances": num_appliances,
        "physics_kwh": physics_kwh,
        "sum_monthly_hours_appliances": sum_monthly_hours,
        "month": month,
        "rainy_days": rainy_days,
        "public_holidays": public_holidays,
    }


def predict_for_user(user_input: dict[str, Any], month_override: int | None = None) -> dict[str, float]:
    feat = build_feature_from_input(user_input, month_override=month_override)
    Xrow = pd.DataFrame([feat])[FEATURE_COLS]
    predicted_kwh = max(0.0, float(model.predict(Xrow)[0]))
    predicted_bill = compute_bill_lkr(predicted_kwh)
    return {
        "predicted_kwh": float(np.round(predicted_kwh, 3)),
        "predicted_bill_lkr": float(np.round(predicted_bill, 2)),
    }


def budget_optimizer_exact(
    people: int,
    month: int,
    appliances: list[str],
    budget_lkr: float,
    tol: float = 1.0,
) -> dict[str, float]:
    recommended_hours = {a: float(default_daily_hours.get(a, 1.0)) for a in appliances}
    blocks = [
        (0, 30, 4, 75),
        (30, 60, 6, 200),
        (60, 90, 14, 400),
        (90, 120, 20, 1000),
        (120, 180, 33, 1500),
        (180, np.inf, 52, 2000),
    ]

    for _ in range(20):
        feat = build_feature_from_input(
            {"people": people, "month": month, "appliances": appliances, "hours_per_day": recommended_hours},
            month_override=month,
        )
        predicted_kwh = float(model.predict(pd.DataFrame([feat])[FEATURE_COLS])[0])
        cost = 0.0
        last_fixed = 75.0
        for low, high, rate, fixed in blocks:
            if predicted_kwh > low:
                used = min(predicted_kwh, high) - low if np.isfinite(high) else predicted_kwh - low
                cost += used * rate
                last_fixed = fixed
        predicted_bill = cost + last_fixed

        if abs(predicted_bill - budget_lkr) <= tol:
            break
        scale_factor = budget_lkr / max(predicted_bill, 1e-3)
        recommended_hours = {
            a: min(max(h * scale_factor, 0.1), 24.0) for a, h in recommended_hours.items()
        }

    return {a: round(h, 2) for a, h in recommended_hours.items()}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "wattwise-ml"}


@app.post("/predict-usage")
def predict_usage(payload: UsagePredictRequest) -> dict[str, Any]:
    try:
        data = payload.model_dump()
        this_month = predict_for_user(data, month_override=payload.month)
        next_month = predict_for_user(data, month_override=(payload.month % 12) + 1)
        return {"this_month": this_month, "next_month": next_month}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/recommend-budget")
def recommend_budget(payload: BudgetRecommendRequest) -> dict[str, Any]:
    try:
        recommended_hours = budget_optimizer_exact(
            payload.people, payload.month, payload.appliances, payload.budget_lkr
        )
        return {"recommended_hours_per_day": recommended_hours}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/simulate-tariff")
def simulate_tariff(payload: TariffSimulateRequest) -> dict[str, Any]:
    baseline_bill = compute_bill_lkr(payload.current_kwh)
    scenarios = []
    for pct in payload.reduction_percents:
        clamped = max(1, min(90, int(pct)))
        new_kwh = round(payload.current_kwh * (1.0 - clamped / 100.0), 2)
        new_bill = compute_bill_lkr(new_kwh)
        monthly_savings = round(max(0.0, baseline_bill - new_bill), 2)
        scenarios.append(
            {
                "reduction_percent": clamped,
                "projected_kwh": new_kwh,
                "projected_bill_lkr": new_bill,
                "monthly_savings_lkr": monthly_savings,
                "annual_savings_lkr": round(monthly_savings * 12, 2),
            }
        )
    return {
        "baseline_kwh": round(payload.current_kwh, 2),
        "baseline_bill_lkr": baseline_bill,
        "scenarios": scenarios,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8001")))
