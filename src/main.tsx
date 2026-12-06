import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import './index.css';
import App from './App';
import { applyThemeToDocument, readStoredThemePreferences } from './context/ThemeContext';

// Immediately confirm bundle readiness so @capgo/capacitor-updater never rolls back after an OTA update
if (Capacitor.isNativePlatform()) {
  try {
    void CapacitorUpdater.notifyAppReady().catch(() => {});
  } catch {
    // ignore if updater plugin unavailable
  }
}

// Synchronously apply persisted theme before React mounts to prevent dark-mode flash
try {
  applyThemeToDocument(readStoredThemePreferences());
} catch {
  // ignore in non-DOM contexts
}

if ('serviceWorker' in navigator && import.meta.env.PROD && !Capacitor.isNativePlatform()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
