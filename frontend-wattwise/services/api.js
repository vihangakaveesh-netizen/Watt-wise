import axios from 'axios';
import { API_URL } from '../src/config.js';

// Create an instance of axios
const api = axios.create({
  // Make sure your backend server is running on this port
  baseURL: `${API_URL}/api`, 
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add a request interceptor to include the token in headers
api.interceptors.request.use((config) => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo'));

  if (userInfo && userInfo.token) {
    config.headers.Authorization = `Bearer ${userInfo.token}`;
  }

  
  return config;
}, (error) => {
  return Promise.reject(error);
});

export default api;
