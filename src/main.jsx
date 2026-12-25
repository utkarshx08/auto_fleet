import React from 'react';
import ReactDOM from 'react-dom/client';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import App from './App.jsx';
import './index.css';

// Ensure MapLibre GL uses the correct worker asset URL across Vite dev and production builds
if (maplibregl?.setWorkerUrl) {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register Service Worker for browser asset & map-tile caching in production builds
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    } else {
      // Keep Vite dev/HMR clean by unregistering any leftover service workers
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => reg.unregister());
      });
    }
  });
}

