import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from "./context/authcontext.jsx";
import { applyTheme, getInitialTheme } from './theme.js';

// Apply the saved / OS-preferred theme before the first render to avoid a light-mode flash.
applyTheme(getInitialTheme());

createRoot(document.getElementById('root')).render(
  <StrictMode>
   <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
