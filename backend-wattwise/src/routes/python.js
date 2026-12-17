const express = require("express");
const axios = require("axios");
const router = express.Router();

const ML_SERVICE_URL = (process.env.ML_SERVICE_URL || "").replace(/\/+$/, "");
const ENERGY_SERVICE_URL = ML_SERVICE_URL || process.env.ENERGY_SERVICE_URL || "http://localhost:8001";
const BUDGET_SERVICE_URL = ML_SERVICE_URL || process.env.BUDGET_SERVICE_URL || "http://localhost:8001";

router.post('/predict-usage', async (req, res) => {
    try {
        const pythonResponse = await axios.post(`${ENERGY_SERVICE_URL}/predict-usage`, req.body);
        res.json(pythonResponse.data);
    } catch (error) {
        console.error('Error calling energy predictor service:', error.message);
        res.status(500).json({ error: 'Energy predictor service error', details: error.message });
    }
});

router.post('/recommend-budget', async (req, res) => {
    try {
        const pythonResponse = await axios.post(`${BUDGET_SERVICE_URL}/recommend-budget`, req.body);
        res.json(pythonResponse.data);
    } catch (error) {
        console.error('Error calling budget recommender service:', error.message);
        res.status(500).json({ error: 'Budget recommender service error', details: error.message });
    }
});

router.post('/simulate-tariff', async (req, res) => {
    try {
        const pythonResponse = await axios.post(`${ENERGY_SERVICE_URL}/simulate-tariff`, req.body);
        res.json(pythonResponse.data);
    } catch (error) {
        console.error('Error calling tariff simulator:', error.message);
        res.status(500).json({ error: 'Tariff simulator error', details: error.message });
    }
});

module.exports = router;
