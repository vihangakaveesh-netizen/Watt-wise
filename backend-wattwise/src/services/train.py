"""Reproducible training CLI for the WattWise household energy model.

Usage (from ``backend-wattwise/``)::

    python src/services/train.py
    python src/services/train.py --seed 7 --n-estimators 400
    python src/services/train.py --model-out src/services/ml-models/rf_energy_model.pkl

Pipeline
--------
1. Load ``datasets/household_monthly_estimates.csv`` (people, month, rainy_days,
   public_holidays, monthly_kwh_estimate).
2. The CSV has no per-household appliance inventory, so one is synthesised with a
   seeded RNG: a core set of common Sri Lankan appliances plus random extras.
   Daily hours start from ``median_daily_hours_per_appliance .json`` and are
   calibrated so the physics estimate tracks the household's reported kWh with
   multiplicative noise. This mimics a questionnaire answer: correlated with real
   consumption but imperfect.
3. Build exactly the same feature vector the FastAPI service uses at inference time
   (``FEATURE_COLS`` in ``ml_service.py``).
4. Train a ``RandomForestRegressor`` on a seeded train/test split and write RMSE,
   MAE and R² to ``ml-models/metrics.json``.

The production model (``rf_energy_model.pkl``) is NOT overwritten by default.
Pass ``--model-out`` with that path to replace it deliberately.
"""

from __future__ import annotations

import argparse
import json
import math
import platform
import sys
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

BASE_DIR = Path(__file__).resolve().parent
DATASETS_DIR = BASE_DIR / "datasets"
MODELS_DIR = BASE_DIR / "ml-models"

DEFAULT_DATA_PATH = DATASETS_DIR / "household_monthly_estimates.csv"
APPLIANCES_PATH = DATASETS_DIR / "appliances_sl.csv"
DEFAULT_HOURS_PATH = DATASETS_DIR / "median_daily_hours_per_appliance .json"
DEFAULT_METRICS_PATH = MODELS_DIR / "metrics.json"
DEFAULT_MODEL_PATH = MODELS_DIR / "rf_energy_model.retrained.pkl"

# Must stay in sync with FEATURE_COLS in ml_service.py.
FEATURE_COLS = [
    "people",
    "num_appliances",
    "physics_kwh",
    "sum_monthly_hours_appliances",
    "month",
    "rainy_days",
    "public_holidays",
]
TARGET_COL = "monthly_kwh_estimate"
REQUIRED_COLS = ["people", "month", "rainy_days", "public_holidays", TARGET_COL]

CORE_APPLIANCES = [
    "Refrigerator (200\u2013300L)",
    "LED Bulb",
    "Ceiling Fan",
    "Rice Cooker",
    "LED TV (40\u201350 in)",
]
AC_APPLIANCES = {"Inverter AC (9000\u201312000 BTU)", "Non-inverter AC (12000 BTU)"}

DAYS_PER_MONTH = 30.0
HOURS_PER_DAY = 24.0


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Retrain the WattWise household energy model.")
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA_PATH, help="Household CSV path.")
    parser.add_argument("--metrics-out", type=Path, default=DEFAULT_METRICS_PATH, help="Metrics JSON output path.")
    parser.add_argument("--model-out", type=Path, default=DEFAULT_MODEL_PATH, help="Trained model (.pkl) output path.")
    parser.add_argument("--no-save-model", action="store_true", help="Only write metrics, skip saving the model.")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for synthesis, split and model.")
    parser.add_argument("--test-size", type=float, default=0.2, help="Test split fraction (0-1).")
    parser.add_argument("--n-estimators", type=int, default=300, help="Number of trees.")
    parser.add_argument("--max-depth", type=int, default=None, help="Max tree depth (default: unlimited).")
    parser.add_argument("--noise", type=float, default=0.15, help="Std-dev of log-normal noise on self-reported usage.")
    args = parser.parse_args(argv)

    if not 0.0 < args.test_size < 1.0:
        parser.error("--test-size must be between 0 and 1 (exclusive).")
    if args.n_estimators < 1:
        parser.error("--n-estimators must be >= 1.")
    if args.max_depth is not None and args.max_depth < 1:
        parser.error("--max-depth must be >= 1.")
    if args.noise < 0:
        parser.error("--noise must be >= 0.")
    return args


def load_reference_data() -> tuple[dict[str, dict[str, Any]], dict[str, float]]:
    appliances_df = pd.read_csv(APPLIANCES_PATH)
    appl_table = appliances_df.set_index("appliance").to_dict(orient="index")
    with open(DEFAULT_HOURS_PATH, "r", encoding="utf-8") as f:
        default_hours: dict[str, float] = json.load(f)
    return appl_table, default_hours


def load_households(path: Path) -> pd.DataFrame:
    if not path.is_file():
        raise FileNotFoundError(f"Dataset not found: {path}")
    df = pd.read_csv(path)
    missing = [c for c in REQUIRED_COLS if c not in df.columns]
    if missing:
        raise ValueError(f"Dataset is missing required columns: {missing}")
    df = df.dropna(subset=REQUIRED_COLS).copy()
    df = df[(df["people"] >= 1) & (df["month"].between(1, 12)) & (df[TARGET_COL] > 0)]
    if len(df) < 10:
        raise ValueError(f"Not enough valid rows to train ({len(df)}).")
    return df.reset_index(drop=True)


def physics_features(
    appliances: list[str],
    hours_per_day: dict[str, float],
    appl_table: dict[str, dict[str, Any]],
) -> tuple[float, float]:
    """Return (physics_kwh, sum_monthly_hours) using the same formula as ml_service.py."""
    power_time_wh = 0.0
    standby_wh = 0.0
    sum_monthly_hours = 0.0
    for name in appliances:
        spec = appl_table[name]
        monthly_hours = float(hours_per_day[name]) * DAYS_PER_MONTH
        power_time_wh += float(spec["typical_w"]) * monthly_hours
        standby_wh += float(spec.get("standby_w", 0.0)) * DAYS_PER_MONTH * HOURS_PER_DAY
        sum_monthly_hours += monthly_hours
    return (power_time_wh + standby_wh) / 1000.0, sum_monthly_hours


def synthesize_appliances(
    people: int,
    target_kwh: float,
    rng: np.random.Generator,
    appl_table: dict[str, dict[str, Any]],
    default_hours: dict[str, float],
    noise: float,
) -> tuple[list[str], dict[str, float]]:
    core = [a for a in CORE_APPLIANCES if a in appl_table]
    extras_pool = [a for a in appl_table if a not in core]

    n_extra = int(min(len(extras_pool), rng.integers(1, 4) + min(people, 6) // 2))
    extras = list(rng.choice(extras_pool, size=n_extra, replace=False)) if n_extra else []
    # A household realistically has at most one AC type.
    acs = [a for a in extras if a in AC_APPLIANCES]
    if len(acs) > 1:
        extras = [a for a in extras if a not in AC_APPLIANCES] + [acs[0]]
    appliances = core + [str(a) for a in extras]

    hours = {
        a: float(default_hours.get(a, 0.5)) * float(rng.lognormal(mean=0.0, sigma=0.3))
        for a in appliances
    }
    hours = {a: min(max(h, 0.05), HOURS_PER_DAY) for a, h in hours.items()}

    # Calibrate active-use hours so the physics estimate tracks a noisy "self-reported" kWh.
    reported_kwh = target_kwh * float(rng.lognormal(mean=0.0, sigma=noise))
    physics_kwh, _ = physics_features(appliances, hours, appl_table)
    standby_kwh = sum(
        float(appl_table[a].get("standby_w", 0.0)) * DAYS_PER_MONTH * HOURS_PER_DAY for a in appliances
    ) / 1000.0
    active_kwh = physics_kwh - standby_kwh
    if active_kwh > 0:
        scale = min(max((reported_kwh - standby_kwh) / active_kwh, 0.05), 5.0)
        hours = {a: round(min(max(h * scale, 0.05), HOURS_PER_DAY), 4) for a, h in hours.items()}
    return appliances, hours


def build_feature_frame(
    households: pd.DataFrame,
    rng: np.random.Generator,
    appl_table: dict[str, dict[str, Any]],
    default_hours: dict[str, float],
    noise: float,
) -> pd.DataFrame:
    rows: list[dict[str, Any]] = []
    for rec in households.itertuples(index=False):
        people = int(rec.people)
        target = float(getattr(rec, TARGET_COL))
        appliances, hours = synthesize_appliances(people, target, rng, appl_table, default_hours, noise)
        physics_kwh, sum_hours = physics_features(appliances, hours, appl_table)
        rows.append(
            {
                "people": people,
                "num_appliances": len(appliances),
                "physics_kwh": physics_kwh,
                "sum_monthly_hours_appliances": sum_hours,
                "month": int(rec.month),
                "rainy_days": int(rec.rainy_days),
                "public_holidays": int(rec.public_holidays),
            }
        )
    return pd.DataFrame(rows, columns=FEATURE_COLS)


def regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    return {
        "rmse": round(float(math.sqrt(mean_squared_error(y_true, y_pred))), 4),
        "mae": round(float(mean_absolute_error(y_true, y_pred)), 4),
        "r2": round(float(r2_score(y_true, y_pred)), 4),
    }


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    rng = np.random.default_rng(args.seed)

    appl_table, default_hours = load_reference_data()
    households = load_households(args.data)
    X = build_feature_frame(households, rng, appl_table, default_hours, args.noise)
    y = households[TARGET_COL].astype(float).to_numpy()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=args.test_size, random_state=args.seed
    )

    model = RandomForestRegressor(
        n_estimators=args.n_estimators,
        max_depth=args.max_depth,
        random_state=args.seed,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)

    test_metrics = regression_metrics(y_test, model.predict(X_test))
    train_metrics = regression_metrics(y_train, model.predict(X_train))
    physics_baseline = regression_metrics(y_test, X_test["physics_kwh"].to_numpy())

    try:
        dataset_label = str(args.data.resolve().relative_to(BASE_DIR)).replace("\\", "/")
    except ValueError:
        dataset_label = args.data.name

    metrics = {
        "model": "RandomForestRegressor",
        "target": TARGET_COL,
        "units": "kWh/month",
        "dataset": dataset_label,
        "features": FEATURE_COLS,
        "n_rows": int(len(households)),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "params": {
            "seed": args.seed,
            "test_size": args.test_size,
            "n_estimators": args.n_estimators,
            "max_depth": args.max_depth,
            "noise": args.noise,
        },
        "test": test_metrics,
        "train": train_metrics,
        "physics_baseline_test": physics_baseline,
        "feature_importances": {
            col: round(float(imp), 4) for col, imp in zip(FEATURE_COLS, model.feature_importances_)
        },
        "versions": {
            "python": platform.python_version(),
            "scikit_learn": sklearn.__version__,
            "pandas": pd.__version__,
            "numpy": np.__version__,
        },
    }

    args.metrics_out.parent.mkdir(parents=True, exist_ok=True)
    with open(args.metrics_out, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)
        f.write("\n")

    if not args.no_save_model:
        args.model_out.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(model, args.model_out)
        print(f"Model saved to {args.model_out}")

    print(
        f"Test  RMSE={test_metrics['rmse']:.3f}  MAE={test_metrics['mae']:.3f}  R2={test_metrics['r2']:.4f}  "
        f"(n_test={len(X_test)})"
    )
    print(f"Metrics written to {args.metrics_out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
