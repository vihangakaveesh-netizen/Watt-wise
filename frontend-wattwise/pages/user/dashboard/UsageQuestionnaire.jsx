import React, { useState, useContext } from 'react';
import axios from 'axios';
import { API_URL } from '../../../src/config.js';
import './styles/UsageQuestionnaire.css';
import AuthContext from '../../../src/context/authcontext.jsx'; // added context

// Mock appliance list - in a real app, fetch this from your Node.js backend
const AVAILABLE_APPLIANCES = [
  "Ceiling Fan", "Refrigerator (200–300L)", "LED TV (40–50 in)",
  "Rice Cooker", "Electric Kettle", "Washing Machine (6-8kg)",
  "Laptop", "Desktop Computer", "Incandescent Bulb (60W)", "LED Bulb (9W)"
];

// Main component
export default function UsageQuestionnaire() {
  const { user } = useContext(AuthContext); // get user from context
  const userId = user?.userId;
  const token = user?.token;

  const [people, setPeople] = useState(2);
  const [selectedAppliances, setSelectedAppliances] = useState({});
  const [prediction, setPrediction] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleApplianceChange = (appliance) => {
    setSelectedAppliances(prev => {
      const newSelection = { ...prev };
      if (newSelection[appliance]) {
        delete newSelection[appliance]; // Deselect
      } else {
        newSelection[appliance] = { usage: 1 }; // Select with default 1 hour
      }
      return newSelection;
    });
  };

  // Ensure usage hours are between 0 and 24
  const handleUsageChange = (appliance, usage) => {
    const newUsage = Math.max(0, Math.min(24, parseFloat(usage) || 0));
    setSelectedAppliances(prev => ({
      ...prev,
      [appliance]: { ...prev[appliance], usage: newUsage }
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setPrediction(null);

    const payload = {
      people: parseInt(people, 10),
      month: new Date().getMonth() + 1,
      appliances: Object.keys(selectedAppliances),
      hours_per_day: Object.entries(selectedAppliances).reduce((acc, [name, data]) => {
        acc[name] = data.usage;
        return acc;
      }, {})
    };

    try {
      // 1️⃣ Call the Python ML API (via Express proxy)
      const response = await axios.post(`${API_URL}/api/python/predict-usage`, payload);
      setPrediction(response.data);

      // 2️⃣ Prepare payload for Node.js backend (MongoDB)
      const forecastPayload = {
        user: userId,
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear(),
        predictions: response.data,
        modelVersion: "v1.0"
      };

      // 3️⃣ Send to Node.js backend
      await axios.post(`${API_URL}/api/forecast`, forecastPayload, {
        headers: { Authorization: `Bearer ${token}` } // include JWT
      });

    } catch (err) {
      setError('Failed to get prediction or save forecast. Please try again.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const selectedNames = Object.keys(selectedAppliances);

  // Render the form and results
  return (
    <div className="ww-page ww-page--narrow questionnaire-page">
      <div className="ww-page-header">
        <div>
          <h1>Energy Usage Survey</h1>
          <p>Fill this out to predict your next electricity bill.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="ww-card ww-form">
        <div className="ww-field">
          <label htmlFor="people" className="ww-label">How many people live in your house?</label>
          <input
            id="people"
            type="number"
            value={people}
            onChange={(e) => setPeople(e.target.value)}
            min="1"
            className="ww-input ww-input--sm"
            required
          />
        </div>

        <fieldset className="ww-field questionnaire-fieldset">
          <legend className="ww-label">Which appliances do you use regularly?</legend>
          <div className="ww-grid ww-grid--auto">
            {AVAILABLE_APPLIANCES.map(appliance => {
              const checked = !!selectedAppliances[appliance];
              return (
                <label
                  key={appliance}
                  htmlFor={appliance}
                  className={`ww-check${checked ? ' ww-check--checked' : ''}`}
                >
                  <input
                    type="checkbox"
                    id={appliance}
                    checked={checked}
                    onChange={() => handleApplianceChange(appliance)}
                  />
                  <span>{appliance}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {selectedNames.length > 0 && (
          <fieldset className="ww-field questionnaire-fieldset">
            <legend className="ww-label">How many hours per day do you use them?</legend>
            <div className="usage-inputs">
              {selectedNames.map(appliance => (
                <div key={appliance} className="usage-input-item">
                  <label htmlFor={`usage-${appliance}`}>{appliance}</label>
                  <input
                    id={`usage-${appliance}`}
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    className="ww-input"
                    value={selectedAppliances[appliance].usage}
                    onChange={(e) => handleUsageChange(appliance, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        )}

        {error && <div className="ww-alert ww-alert--error" role="alert">{error}</div>}

        <button type="submit" className="ww-btn ww-btn--primary ww-btn--block" disabled={isLoading}>
          {isLoading ? 'Predicting...' : 'Predict My Bill'}
        </button>
      </form>

      {prediction && (
        <section className="ww-card" aria-live="polite">
          <h2>Prediction Results</h2>
          <div className="ww-grid ww-grid--2">
            <div className="ww-stat">
              <span className="ww-stat-label">This month</span>
              <span className="ww-stat-value ww-stat-value--primary">
                {prediction.this_month?.predicted_kwh} kWh
              </span>
              <span className="ww-stat-sub">LKR {prediction.this_month?.predicted_bill_lkr}</span>
            </div>
            <div className="ww-stat">
              <span className="ww-stat-label">Next month</span>
              <span className="ww-stat-value">{prediction.next_month?.predicted_kwh} kWh</span>
              <span className="ww-stat-sub">LKR {prediction.next_month?.predicted_bill_lkr}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
