import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';
import { initializeBrowserFallback } from './services/browserFallback';
import { initializeTauriBridge } from './services/tauriBridge';
import { ErrorBoundary } from './components/ErrorBoundary';

// Prefer native Rust (Tauri v2) backend when available; otherwise Electron preload or web fallback
if (!initializeTauriBridge()) {
  initializeBrowserFallback();
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary fallbackTitle="SculkDock Engine Safety Shield">
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

