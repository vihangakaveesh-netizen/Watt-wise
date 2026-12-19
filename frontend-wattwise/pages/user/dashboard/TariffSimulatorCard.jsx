import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_URL } from '../../../src/config.js';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';

const REDUCTION_OPTIONS = [10, 20, 30];
const DEFAULT_KWH = 150;
const MAX_KWH = 5000;

const formatLkr = (value) =>
  `LKR ${Number(value || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function TariffSimulatorCard({ initialKwh }) {
  const startingKwh = Number(initialKwh) > 0 ? Number(initialKwh) : DEFAULT_KWH;

  const [kwhInput, setKwhInput] = useState(String(startingKwh));
  const [reduction, setReduction] = useState(20);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const parsedKwh = Number(kwhInput);
  const kwhValid = Number.isFinite(parsedKwh) && parsedKwh > 0 && parsedKwh <= MAX_KWH;

  useEffect(() => {
    if (!kwhValid) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await axios.post(
          `${API_URL}/api/python/simulate-tariff`,
          { current_kwh: parsedKwh, reduction_percents: REDUCTION_OPTIONS },
          { signal: controller.signal, timeout: 15000 }
        );
        setResult(data);
      } catch (err) {
        if (axios.isCancel(err)) return;
        setResult(null);
        setError('Tariff simulator is unavailable right now. Please try again shortly.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [parsedKwh, kwhValid]);

  const scenario = result?.scenarios?.find((s) => s.reduction_percent === reduction);

  const chartData = result && scenario
    ? [
        { name: 'Current', bill: result.baseline_bill_lkr, kwh: result.baseline_kwh },
        { name: `-${reduction}% kWh`, bill: scenario.projected_bill_lkr, kwh: scenario.projected_kwh },
      ]
    : [];

  return (
    <div className="tariff-simulator-section dashboard-card">
      <div className="tariff-header">
        <h2>What-If CEB Tariff Savings Simulator</h2>
        <span className="tariff-subtitle">2025 CEB domestic block tariff</span>
      </div>

      <div className="tariff-controls">
        <label className="tariff-kwh-label">
          Current monthly usage (kWh)
          <input
            type="number"
            min="1"
            max={MAX_KWH}
            step="1"
            value={kwhInput}
            onChange={(e) => setKwhInput(e.target.value)}
            className="tariff-kwh-input"
          />
        </label>

        <div className="tariff-reduction">
          <span className="tariff-reduction-label">Reduce usage by: <strong>{reduction}%</strong></span>
          <input
            type="range"
            min={REDUCTION_OPTIONS[0]}
            max={REDUCTION_OPTIONS[REDUCTION_OPTIONS.length - 1]}
            step="10"
            value={reduction}
            onChange={(e) => setReduction(Number(e.target.value))}
            aria-label="kWh reduction percentage"
            className="tariff-slider"
          />
          <div className="tariff-buttons" role="group" aria-label="Reduction presets">
            {REDUCTION_OPTIONS.map((pct) => (
              <button
                key={pct}
                type="button"
                className={`tariff-btn${pct === reduction ? ' active' : ''}`}
                onClick={() => setReduction(pct)}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>
      </div>

      {!kwhValid && (
        <p className="tariff-error">Enter a usage value between 1 and {MAX_KWH} kWh.</p>
      )}
      {kwhValid && error && <p className="tariff-error">{error}</p>}
      {kwhValid && !error && loading && !result && <p className="tariff-loading">Calculating savings...</p>}

      {kwhValid && !error && result && scenario && (
        <div className="tariff-results">
          <div className="tariff-summary">
            <div className="tariff-stat">
              <span>Current bill</span>
              <strong>{formatLkr(result.baseline_bill_lkr)}</strong>
              <small>{result.baseline_kwh} kWh</small>
            </div>
            <div className="tariff-stat">
              <span>Projected bill</span>
              <strong>{formatLkr(scenario.projected_bill_lkr)}</strong>
              <small>{scenario.projected_kwh} kWh</small>
            </div>
            <div className="tariff-saved-badge">
              <span>You save</span>
              <strong>{formatLkr(scenario.monthly_savings_lkr)}/mo</strong>
              <small>{formatLkr(scenario.annual_savings_lkr)}/yr</small>
            </div>
          </div>

          <div className="tariff-chart">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis tickFormatter={(v) => v.toLocaleString('en-LK')} />
                <Tooltip formatter={(value) => [formatLkr(value), 'Monthly bill']} />
                <Bar dataKey="bill" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, idx) => (
                    <Cell key={entry.name} fill={idx === 0 ? '#94a3b8' : '#059669'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
