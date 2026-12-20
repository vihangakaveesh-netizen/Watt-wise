import React, { useEffect, useState, useContext } from "react";
import axios from "axios";
import { API_URL } from "../../src/config.js";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import AuthContext from "../../src/context/authcontext.jsx";
import { exportPowerBiCsv } from "../../src/utils/powerBiExport.js";
import "./style/ReportGenerator.css";

const COLORS = [
  "#10b981", "#3b82f6", "#f59e0b", "#ef4444",
  "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16",
  "#f97316", "#14b8a6", "#6366f1", "#64748b"
];

const CITY_OPTIONS = [
  "Colombo", "Mount Lavinia", "Kesbewa", "Maharagama", "Moratuwa", "Ratnapura",
  "Negombo", "Kandy", "Sri Jayewardenepura Kotte", "Kalmunai", "Trincomalee",
  "Galle", "Jaffna", "Athurugiriya", "Weligama", "Matara", "Kolonnawa",
  "Gampaha", "Puttalam", "Badulla", "Kalutara", "Bentota", "Mannar", "Kurunegala"
];

const formatKwh = (value) => `${Number(value || 0).toFixed(2)} kWh`;

export default function ReportGenerator() {
  const { user } = useContext(AuthContext);
  const [appliances, setAppliances] = useState([]);
  const [forecasts, setForecasts] = useState([]);
  const [regionData, setRegionData] = useState([]);
  const [selectedRegion, setSelectedRegion] = useState("");
  const [regionStats, setRegionStats] = useState({ users: 0, usage: 0 });
  const [monthlyUsageData, setMonthlyUsageData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportStatus, setExportStatus] = useState(null);

  useEffect(() => {

    if (!user?.token) return;


    const fetchData = async () => {
      try {
        const applianceRes = await axios.get(`${API_URL}/api/user-appliances/user-appliances`, {
          headers: { Authorization: `Bearer ${user.token}` },
        });

        const forecastRes = await axios.get(`${API_URL}/api/forecasts`, {
          headers: { Authorization: `Bearer ${user.token}` },
        });

        setAppliances(applianceRes.data);
        setForecasts(forecastRes.data);

        // ----- Pie Chart: Regional Usage -----
        const regionMap = {};
        applianceRes.data.forEach((appl) => {
          const region = CITY_OPTIONS.includes(appl.location) ? appl.location : "Other";
          if (!regionMap[region]) regionMap[region] = { users: new Set(), usage: 0 };
        });

        forecastRes.data.forEach((fc) => {
          const userId = fc.user?._id;
          const userAppliance = applianceRes.data.find((a) => a.userId === userId);
          const region = userAppliance && CITY_OPTIONS.includes(userAppliance.location)
            ? userAppliance.location
            : "Other";

          if (!regionMap[region]) regionMap[region] = { users: new Set(), usage: 0 };
          regionMap[region].users.add(userId);
          regionMap[region].usage += fc.predictions?.this_month?.predicted_kwh || 0;
        });

        const chartData = Object.keys(regionMap).map((region) => ({
          name: region,
          value: parseFloat(regionMap[region].usage.toFixed(2)),
        }));

        setRegionData(chartData);

        // ----- Line Chart: Monthly Total Usage -----
        const monthlyMap = {};
        forecastRes.data.forEach((fc) => {
          ["this_month", "next_month"].forEach((key) => {
            if (fc.predictions?.[key]?.predicted_kwh !== undefined) {
              const month = fc.predictions[key].month || key; // fallback
              monthlyMap[month] = (monthlyMap[month] || 0) + fc.predictions[key].predicted_kwh;
            }
          });
        });

        const monthlyChartData = Object.keys(monthlyMap)
          .sort() // ensure chronological order if keys are like 'Jan', 'Feb'
          .map((month) => ({
            month,
            usage: parseFloat(monthlyMap[month].toFixed(2)),
          }));

        setMonthlyUsageData(monthlyChartData);

      } catch (err) {
        console.error("Error fetching report data:", err);
        setError("Report data could not be loaded. The API may be waking up; refresh in a few seconds.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user]);

  useEffect(() => {
    if (!selectedRegion) return;

    const usersInRegion = appliances
      .filter((a) => a.location === selectedRegion)
      .map((a) => a.userId);

    const usageInRegion = forecasts
      .filter((f) => usersInRegion.includes(f.user?._id))
      .reduce((acc, f) => acc + (f.predictions?.this_month?.predicted_kwh || 0), 0);

    setRegionStats({
      users: new Set(usersInRegion).size,
      usage: parseFloat(usageInRegion.toFixed(2)),
    });
  }, [selectedRegion, appliances, forecasts]);

  const hasExportData = appliances.length > 0 || forecasts.length > 0;

  const handlePowerBiExport = () => {
    try {
      const rowCount = exportPowerBiCsv(appliances, forecasts);
      setExportStatus({ type: "success", message: `Exported ${rowCount} rows for Power BI.` });
    } catch (err) {
      console.error("Power BI CSV export failed:", err);
      setExportStatus({ type: "error", message: "CSV export failed. Please try again." });
    }
  };

  if (loading) {
    return (
      <div className="ww-loading" role="status">
        <span className="ww-spinner" aria-hidden="true" />
        Loading report...
      </div>
    );
  }

  return (
    <div className="ww-page report-generator">
      <div className="ww-page-header">
        <div>
          <h1>Energy Usage Reports</h1>
          <p>Regional and monthly usage across all households, exportable to Power BI.</p>
        </div>
        <button
          type="button"
          className="ww-btn ww-btn--primary"
          onClick={handlePowerBiExport}
          disabled={!hasExportData}
          title={hasExportData ? "Download a Power BI ready CSV" : "No report data to export yet"}
        >
          Export Power BI CSV
        </button>
      </div>

      {error && <div className="ww-alert ww-alert--error" role="alert">{error}</div>}

      {exportStatus && (
        <div
          className={`ww-alert ${exportStatus.type === "error" ? "ww-alert--error" : "ww-alert--success"}`}
          role="status"
        >
          {exportStatus.message}
        </div>
      )}

      <p className="report-export-note ww-muted">
        The CSV has one table with a <code>record_type</code> column:
        {" "}<strong>appliance_usage</strong>, <strong>monthly_forecast</strong> and
        {" "}<strong>tariff_breakdown</strong> (2025 CEB blocks + fixed charge). Load it in Power BI with
        Get Data → Text/CSV and filter by <code>record_type</code>.
      </p>

      <div className="ww-grid ww-grid--2">
        {/* Pie Chart */}
        <section className="ww-card">
          <h2>Regional Usage</h2>
          {regionData.length > 0 ? (
            <ResponsiveContainer width="100%" height={360}>
              <PieChart>
                <Pie
                  data={regionData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={110}
                  label={(entry) => `${entry.name}: ${formatKwh(entry.value)}`}
                >
                  {regionData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatKwh(value)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="ww-empty">No regional usage data yet.</div>
          )}
        </section>

        {/* Line Chart */}
        <section className="ww-card">
          <h2>Monthly Total Usage</h2>
          {monthlyUsageData.length > 0 ? (
            <ResponsiveContainer width="100%" height={360}>
              <LineChart data={monthlyUsageData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(value) => formatKwh(value)} />
                <Legend />
                <Line type="monotone" dataKey="usage" stroke="#10b981" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="ww-empty">No monthly forecasts yet.</div>
          )}
        </section>
      </div>

      {/* Region Filter */}
      <section className="ww-card">
        <div className="report-region-filter">
          <div className="ww-field">
            <label htmlFor="region" className="ww-label">Select city</label>
            <select
              id="region"
              className="ww-select"
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
            >
              <option value="">-- Choose City --</option>
              {CITY_OPTIONS.map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
          </div>

          {selectedRegion && (
            <div className="ww-grid ww-grid--2 report-region-stats" aria-live="polite">
              <div className="ww-stat">
                <span className="ww-stat-label">{selectedRegion} users</span>
                <span className="ww-stat-value">{regionStats.users}</span>
              </div>
              <div className="ww-stat">
                <span className="ww-stat-label">{selectedRegion} usage</span>
                <span className="ww-stat-value ww-stat-value--primary">
                  {regionStats.usage.toLocaleString()} kWh
                </span>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
