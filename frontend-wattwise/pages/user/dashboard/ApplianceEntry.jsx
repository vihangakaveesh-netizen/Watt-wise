import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { API_URL } from '../../../src/config.js';
import './styles/ApplianceEntry.css';
import { useLocation, useNavigate } from 'react-router-dom';
import AuthContext from '../../../src/context/authcontext.jsx'; // <-- Import AuthContext

const AVAILABLE_APPLIANCES = [
  "Ceiling Fan", "Pedestal Fan", "Refrigerator (200–300L)",
  "Inverter AC (9000–12000 BTU)", "Non-inverter AC (12000 BTU)",
  "LED TV (40–50 in)", "Laptop", "Desktop PC", "Washing Machine (Front-load)",
  "Rice Cooker", "Electric Kettle", "Microwave Oven", "Iron", "Water Pump",
  "Incandescent Bulb", "LED Bulb", "Water Heater (Instant)", "Blender"
];

const CITY_OPTIONS = [
  "Colombo", "Mount Lavinia", "Kesbewa", "Maharagama", "Moratuwa", "Ratnapura",
  "Negombo", "Kandy", "Sri Jayewardenepura Kotte", "Kalmunai", "Trincomalee",
  "Galle", "Jaffna", "Athurugiriya", "Weligama", "Matara", "Kolonnawa",
  "Gampaha", "Puttalam", "Badulla", "Kalutara", "Bentota", "Mannar", "Kurunegala"
];

export default function ApplianceEntry() {
  const navigate = useNavigate();
  const locationObj = useLocation();
  const { state } = locationObj;

  // <-- Get userId and token from AuthContext first
  const { user } = useContext(AuthContext);
  const userId = user?.userId || state?.userId;
  const token = user?.token || state?.token;

  const [location, setLocation] = useState('');
  const [selectedAppliances, setSelectedAppliances] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchAppliances = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/user-appliances/${userId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setLocation(res.data.location || '');
        const appliances = {};
        (res.data.appliances || []).forEach(a => {
          appliances[a.name] = true;
        });
        setSelectedAppliances(appliances);
      } catch (err) {
        console.log('No existing appliances found or error:', err.response?.data || err.message);
      }
    };
    if (userId && token) fetchAppliances();
  }, [userId, token]);

  const handleApplianceChange = (appliance) => {
    setSelectedAppliances(prev => {
      const newSelection = { ...prev };
      if (newSelection[appliance]) delete newSelection[appliance];
      else newSelection[appliance] = true;
      return newSelection;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    const payload = {
      location,
      appliances: Object.keys(selectedAppliances).map(name => ({ name }))
    };

    try {
      await axios.post(`${API_URL}/api/user-appliances/${userId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      // ✅ Show success alert
      alert('Appliances saved successfully!');

      // ✅ Redirect back to profile with userId & token
      navigate('/profile', { state: { userId, token } });
    } catch (err) {
      setError('Failed to save appliances.');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = Object.keys(selectedAppliances).length;

  return (
    <div className="ww-page ww-page--narrow appliance-entry-page">
      <div className="ww-page-header">
        <div>
          <h1>My Appliances</h1>
          <p>Choose your city and the appliances you use at home.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="ww-card ww-form">
        <div className="ww-field">
          <label htmlFor="location" className="ww-label">Location</label>
          <select
            id="location"
            className="ww-select"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            required
          >
            <option value="">Select your city</option>
            {CITY_OPTIONS.map(city => (
              <option key={city} value={city}>{city}</option>
            ))}
          </select>
        </div>

        <fieldset className="ww-field appliance-fieldset">
          <legend className="ww-label">
            Select appliances <span className="ww-hint">({selectedCount} selected)</span>
          </legend>
          <div className="ww-grid ww-grid--auto">
            {AVAILABLE_APPLIANCES.map(a => {
              const checked = !!selectedAppliances[a];
              return (
                <label key={a} htmlFor={a} className={`ww-check${checked ? ' ww-check--checked' : ''}`}>
                  <input
                    type="checkbox"
                    id={a}
                    checked={checked}
                    onChange={() => handleApplianceChange(a)}
                  />
                  <span>{a}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {error && <div className="ww-alert ww-alert--error" role="alert">{error}</div>}

        <button type="submit" className="ww-btn ww-btn--primary ww-btn--block" disabled={saving}>
          {saving ? 'Saving...' : 'Save Appliances'}
        </button>
      </form>
    </div>
  );
}
