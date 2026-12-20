import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { API_URL } from '../../src/config.js';
import AuthContext from '../../src/context/authcontext.jsx';
import './style/AdminDahsboardPage.css';

const formatNumber = (value, digits = 2) =>
  Number(value || 0).toLocaleString('en-LK', { maximumFractionDigits: digits });

export default function AdminDashboard() {
  const { user } = useContext(AuthContext);
  const token = user?.token;

  const [forecasts, setForecasts] = useState([]);
  const [filteredForecasts, setFilteredForecasts] = useState([]);
  const [totalForecasts, setTotalForecasts] = useState({ thisMonth: 0, nextMonth: 0 });
  const [totalUsage, setTotalUsage] = useState(0);
  const [totalUsers, setTotalUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    if (!token) return;

    const fetchAdminData = async () => {
      try {
        // Fetch forecasts
        const forecastRes = await axios.get(`${API_URL}/api/forecasts`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setForecasts(forecastRes.data);
        setFilteredForecasts(forecastRes.data);

        // Fetch users
        const userRes = await axios.get(`${API_URL}/api/users`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const normalUsers = userRes.data.filter(u => u.role === 'user');
        setTotalUsers(normalUsers.length);
      } catch (err) {
        console.error('Error fetching admin dashboard data:', err.response?.data || err.message);
        setError('Some admin data could not be loaded. The API may be waking up; refresh in a few seconds.');
      } finally {
        setLoading(false);
      }
    };

    fetchAdminData();
  }, [token]);

  // Filter forecasts by selected date range
  useEffect(() => {
    if (!startDate && !endDate) {
      setFilteredForecasts(forecasts);
      return;
    }

    const start = startDate ? new Date(startDate) : new Date('1970-01-01');
    const end = endDate ? new Date(`${endDate}T23:59:59.999`) : new Date();

    const filtered = forecasts.filter(f => {
      const forecastDate = new Date(f.createdAt);
      return forecastDate >= start && forecastDate <= end;
    });

    setFilteredForecasts(filtered);
  }, [startDate, endDate, forecasts]);

  // Calculate totals
  useEffect(() => {
    let thisMonthTotal = 0;
    let nextMonthTotal = 0;
    let usageTotal = 0;

    filteredForecasts.forEach(f => {
      thisMonthTotal += f.predictions?.this_month?.predicted_bill_lkr || 0;
      nextMonthTotal += f.predictions?.next_month?.predicted_bill_lkr || 0;
      usageTotal += f.predictions?.this_month?.predicted_kwh || 0;
    });

    setTotalForecasts({ thisMonth: thisMonthTotal, nextMonth: nextMonthTotal });
    setTotalUsage(usageTotal);
  }, [filteredForecasts]);

  if (loading) {
    return (
      <div className="ww-loading" role="status">
        <span className="ww-spinner" aria-hidden="true" />
        Loading admin dashboard...
      </div>
    );
  }

  return (
    <div className="ww-page admin-dashboard">
      <div className="ww-page-header">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Forecasted bills and usage across all WattWise households.</p>
        </div>
        <Link to="/reports" className="ww-btn ww-btn--secondary">View reports & Power BI export</Link>
      </div>

      {error && <div className="ww-alert ww-alert--error" role="alert">{error}</div>}

      {/* Date Range Filter */}
      <section className="ww-card admin-filter" aria-label="Date range filter">
        <div className="ww-field">
          <label htmlFor="admin-start-date" className="ww-label">Start date</label>
          <input
            id="admin-start-date"
            type="date"
            className="ww-input"
            value={startDate}
            onChange={e => setStartDate(e.target.value)}
          />
        </div>
        <div className="ww-field">
          <label htmlFor="admin-end-date" className="ww-label">End date</label>
          <input
            id="admin-end-date"
            type="date"
            className="ww-input"
            value={endDate}
            onChange={e => setEndDate(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="ww-btn ww-btn--secondary"
          onClick={() => { setStartDate(''); setEndDate(''); }}
          disabled={!startDate && !endDate}
        >
          Reset filter
        </button>
      </section>

      <section className="ww-grid ww-grid--3 admin-stats" aria-label="Totals">
        <div className="ww-stat">
          <span className="ww-stat-label">Forecasted bills — this month</span>
          <span className="ww-stat-value ww-stat-value--primary">LKR {formatNumber(totalForecasts.thisMonth)}</span>
          <span className="ww-stat-sub">Next month: LKR {formatNumber(totalForecasts.nextMonth)}</span>
        </div>
        <div className="ww-stat">
          <span className="ww-stat-label">Total usage</span>
          <span className="ww-stat-value">{formatNumber(totalUsage)} kWh</span>
          <span className="ww-stat-sub">{filteredForecasts.length} forecast{filteredForecasts.length === 1 ? '' : 's'} in range</span>
        </div>
        <div className="ww-stat">
          <span className="ww-stat-label">Registered users</span>
          <span className="ww-stat-value">{totalUsers}</span>
          <span className="ww-stat-sub">Role: user</span>
        </div>
      </section>

      {/* List of filtered forecasts */}
      <section className="ww-card">
        <h2>Filtered Forecasts</h2>
        {filteredForecasts.length === 0 ? (
          <div className="ww-empty">No forecasts for this period.</div>
        ) : (
          <div className="ww-table-wrap">
            <table className="ww-table">
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Date</th>
                  <th scope="col" className="ww-num">This Month (LKR)</th>
                  <th scope="col" className="ww-num">Next Month (LKR)</th>
                  <th scope="col" className="ww-num">Usage (kWh)</th>
                </tr>
              </thead>
              <tbody>
                {filteredForecasts.map(f => (
                  <tr key={f._id}>
                    <td>{f.user?.name || 'Unknown user'}</td>
                    <td>{new Date(f.createdAt).toLocaleDateString()}</td>
                    <td className="ww-num">{formatNumber(f.predictions?.this_month?.predicted_bill_lkr)}</td>
                    <td className="ww-num">{formatNumber(f.predictions?.next_month?.predicted_bill_lkr)}</td>
                    <td className="ww-num">{formatNumber(f.predictions?.this_month?.predicted_kwh, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
