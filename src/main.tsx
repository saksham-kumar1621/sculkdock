import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';
import { initializeBrowserFallback } from './services/browserFallback';
import { ErrorBoundary } from './components/ErrorBoundary';

// Initialize web browser fallback if not inside Electron desktop environment
initializeBrowserFallback();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary fallbackTitle="SculkDock Engine Safety Shield">
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

