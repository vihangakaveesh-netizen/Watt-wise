import React, { useEffect, useState, useContext } from 'react';
import axios from 'axios';
import { API_URL } from '../../../src/config.js';
import { Link, useLocation } from 'react-router-dom';
import AuthContext from '../../../src/context/authcontext.jsx';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import TariffSimulatorCard from './TariffSimulatorCard.jsx';
import './styles/Dashboard.css';

const formatNumber = (value, digits = 2) =>
  Number(value || 0).toLocaleString('en-LK', { maximumFractionDigits: digits });

export default function UserDashboard() {
  const locationObj = useLocation();
  const { state } = locationObj;

  const { user } = useContext(AuthContext);
  const userId = user?.userId || state?.userId;
  const token = user?.token || state?.token;

  const [appliances, setAppliances] = useState([]);
  const [forecasts, setForecasts] = useState([]);
  const [latestPrediction, setLatestPrediction] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        // 1️⃣ Get user appliances
        const appliancesRes = await axios.get(`${API_URL}/api/user-appliances/${userId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setAppliances(appliancesRes.data.appliances || []);

        // 2️⃣ Get user forecasts
        const forecastRes = await axios.get(`${API_URL}/api/forecasts/user/${userId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const sortedForecasts = [...forecastRes.data].sort(
          (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
        );
        setForecasts(sortedForecasts);

        if (sortedForecasts.length > 0) {
          setLatestPrediction(sortedForecasts[sortedForecasts.length - 1]);
        }

        // 3️⃣ Get user recommendations
        const recRes = await axios.get(`${API_URL}/api/user-recommendations/${userId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setRecommendations(recRes.data);

      } catch (err) {
        console.error('Error fetching dashboard data:', err);
        setError('Some dashboard data could not be loaded. The API may be waking up; refresh in a few seconds.');
      } finally {
        setLoading(false);
      }
    };

    if (userId && token) fetchDashboard();
  }, [userId, token]);

  // Chart data for all forecasts over time
  const chartData = forecasts.map(f => ({
    month: `${f.month}/${f.year}`,
    kWh: f.predictions?.this_month?.predicted_kwh || 0,
    bill: f.predictions?.this_month?.predicted_bill_lkr || 0
  }));

  if (loading) {
    return (
      <div className="ww-loading" role="status">
        <span className="ww-spinner" aria-hidden="true" />
        Loading dashboard...
      </div>
    );
  }

  const thisMonth = latestPrediction?.predictions?.this_month;
  const nextMonth = latestPrediction?.predictions?.next_month;
  const recommendedHours = recommendations?.recommended_hours_per_day;

  return (
    <div className="ww-page dashboard-page">
      <div className="ww-page-header">
        <div>
          <h1>Your Energy Dashboard</h1>
          <p>Forecasts, appliance usage and CEB tariff savings in one place.</p>
        </div>
        <Link to="/usage-questionnaire" className="ww-btn ww-btn--primary">
          New usage forecast
        </Link>
      </div>

      {error && <div className="ww-alert ww-alert--error" role="alert">{error}</div>}

      {/* Latest Prediction */}
      <section className="ww-grid ww-grid--3" aria-label="Latest prediction">
        <div className="ww-stat">
          <span className="ww-stat-label">This month</span>
          <span className="ww-stat-value ww-stat-value--primary">
            LKR {formatNumber(thisMonth?.predicted_bill_lkr)}
          </span>
          <span className="ww-stat-sub">{formatNumber(thisMonth?.predicted_kwh, 3)} kWh predicted</span>
        </div>
        <div className="ww-stat">
          <span className="ww-stat-label">Next month</span>
          <span className="ww-stat-value">LKR {formatNumber(nextMonth?.predicted_bill_lkr)}</span>
          <span className="ww-stat-sub">{formatNumber(nextMonth?.predicted_kwh, 3)} kWh predicted</span>
        </div>
        <div className="ww-stat">
          <span className="ww-stat-label">Tracked appliances</span>
          <span className="ww-stat-value">{appliances.length}</span>
          <span className="ww-stat-sub">{forecasts.length} forecast{forecasts.length === 1 ? '' : 's'} saved</span>
        </div>
      </section>

      <div className="ww-grid ww-grid--2">
        {/* Usage & Bill Chart */}
        <section className="ww-card ww-span-all">
          <h2>Usage & Bill Over Time</h2>
          {chartData.length > 0 ? (
            <div className="dashboard-chart">
              <ResponsiveContainer width="100%" height={320}>
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis yAxisId="left" label={{ value: 'kWh', angle: -90, position: 'insideLeft' }} />
                  <YAxis yAxisId="right" orientation="right" label={{ value: 'LKR', angle: -90, position: 'insideRight' }} />
                  <Tooltip />
                  <Legend />
                  <Line yAxisId="left" dataKey="kWh" stroke="#10b981" strokeWidth={2} activeDot={{ r: 6 }} />
                  <Line yAxisId="right" dataKey="bill" stroke="#3b82f6" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="ww-empty">
              No forecasts yet. <Link to="/usage-questionnaire">Run the usage survey</Link> to create your first one.
            </div>
          )}
        </section>

        {/* Appliances */}
        <section className="ww-card">
          <div className="ww-card-header">
            <h2>Your Appliances</h2>
            <Link to="/appliancec-entry" className="ww-btn ww-btn--secondary">Manage</Link>
          </div>
          {appliances.length > 0 ? (
            <ul className="ww-chip-list">
              {appliances.map((a, idx) => (
                <li key={`${a.name}-${idx}`} className="ww-chip">{a.name}</li>
              ))}
            </ul>
          ) : (
            <div className="ww-empty">No appliances added yet.</div>
          )}
        </section>

        {/* Recommendations */}
        <section className="ww-card">
          <div className="ww-card-header">
            <h2>Latest Recommendations</h2>
            <Link to="/budget-setup" className="ww-btn ww-btn--secondary">Set budget</Link>
          </div>
          {recommendedHours && Object.keys(recommendedHours).length > 0 ? (
            <ul className="ww-list">
              {Object.entries(recommendedHours).map(([appliance, hours]) => (
                <li key={appliance} className="ww-list-row">
                  <span>{appliance}</span>
                  <strong>{hours} hrs/day</strong>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ww-empty">No recommendations yet. Set a monthly budget to get daily-hour targets.</div>
          )}
        </section>
      </div>

      {/* What-If CEB Tariff Savings Simulator */}
      <TariffSimulatorCard initialKwh={thisMonth?.predicted_kwh} />
    </div>
  );
}
