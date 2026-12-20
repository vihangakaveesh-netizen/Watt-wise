import React, { useEffect, useState, useContext } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { API_URL } from '../../../src/config.js';
import AuthContext from '../../../src/context/authcontext.jsx';
import './styles/BudgetSetter.css';

export default function BudgetSetup() {
  const { user } = useContext(AuthContext); // get userId and token from context

  const [appliances, setAppliances] = useState([]);
  const [people, setPeople] = useState(1);
  const [budget, setBudget] = useState('');
  const [recommendations, setRecommendations] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const userId = user?.userId;
  const token = user?.token;

  // Fetch user-specific appliances on mount
  useEffect(() => {
    const fetchAppliances = async () => {
      try {
        if (!userId || !token) return;

        const res = await axios.get(`${API_URL}/api/user-appliances/${userId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setAppliances(res.data.appliances || []);
      } catch (err) {
        console.error('Error fetching appliances:', err);
        setError('Failed to fetch your appliances.');
      }
    };
    fetchAppliances();
  }, [userId, token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!budget || appliances.length === 0) return;

    setLoading(true);
    setRecommendations(null);
    setError('');

    const month = new Date().getMonth() + 1; // current month

    try {
      // 1️⃣ Get recommendations from Python service
      const res = await axios.post(`${API_URL}/api/python/recommend-budget`, {
        budget_lkr: parseFloat(budget),
        people,
        month,
        appliances: appliances.map(a => a.name),
      });

      const recommendedHours = res.data.recommended_hours_per_day;
      setRecommendations(recommendedHours);

      // 2️⃣ Send recommendations to Node.js backend
      await axios.post(`${API_URL}/api/user-recommendations`, {
        user: userId,
        recommended_hours_per_day: recommendedHours
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

    } catch (err) {
      console.error('Error fetching recommendations or saving:', err);
      setError('Failed to fetch or save recommendations.');
    }

    setLoading(false);
  };

  return (
    <div className="ww-page ww-page--narrow budget-page">
      <div className="ww-page-header">
        <div>
          <h1>Budget Setup</h1>
          <p>Set a monthly LKR budget and get recommended daily hours per appliance.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="ww-card ww-form">
        <div className="ww-grid ww-grid--2">
          <div className="ww-field">
            <label htmlFor="people" className="ww-label">People in household</label>
            <input
              id="people"
              type="number"
              min="1"
              className="ww-input"
              value={people}
              onChange={(e) => setPeople(Math.max(1, parseInt(e.target.value, 10) || 1))}
              required
            />
          </div>

          <div className="ww-field">
            <label htmlFor="budget" className="ww-label">Monthly budget (LKR)</label>
            <input
              id="budget"
              type="number"
              min="1"
              className="ww-input"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="e.g. 5000"
              required
            />
          </div>
        </div>

        <div className="ww-field">
          <span className="ww-label">Your appliances</span>
          {appliances.length > 0 ? (
            <ul className="ww-chip-list">
              {appliances.map(a => (
                <li key={a.name} className="ww-chip">{a.name}</li>
              ))}
            </ul>
          ) : (
            <div className="ww-empty">
              No appliances saved yet. <Link to="/appliancec-entry">Add your appliances</Link> first.
            </div>
          )}
        </div>

        {error && <div className="ww-alert ww-alert--error" role="alert">{error}</div>}

        <button
          type="submit"
          className="ww-btn ww-btn--primary ww-btn--block"
          disabled={loading || appliances.length === 0}
        >
          {loading ? 'Calculating...' : 'Get Recommendations'}
        </button>
      </form>

      {recommendations && (
        <section className="ww-card" aria-live="polite">
          <h2>Recommended Daily Hours per Appliance</h2>
          <ul className="ww-list">
            {Object.entries(recommendations).map(([app, hours]) => (
              <li key={app} className="ww-list-row">
                <span>{app}</span>
                <strong>{hours} hours/day</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
