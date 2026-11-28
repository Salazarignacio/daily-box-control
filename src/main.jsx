import React from 'react'
import ReactDOM from 'react-dom/client'
import { Settings } from 'luxon'
import App from './App.jsx'
import './paletas.css'
import './index.css'

// Cada día se guarda con su fecha en texto ("27 de noviembre de 2026"). Se fija el español
// para que la clave sea la misma en cualquier dispositivo, aunque esté en otro idioma.
Settings.defaultLocale = 'es-AR'

ReactDOM.createRoot(document.getElementById('root')).render(
    <App />
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(registration => {
      console.log('SW registered: ', registration);
    }).catch(registrationError => {
      console.log('SW registration failed: ', registrationError);
    });
  });
}
