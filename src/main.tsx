import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/react';
import './index.css';
import App from './App.tsx';

// Filtert private URLs aus Analytics-Ereignissen und entfernt sensible Nutzungsdaten.
function sanitizeAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = new URL(event.url, window.location.origin);
  const privateRoutePrefixes = [
    '/admin',
    '/dashboard',
    '/upload',
    '/requests',
    '/request',
    '/benachrichtigungen',
    '/profil',
  ];

  if (privateRoutePrefixes.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))) {
    return null;
  }

  url.pathname = url.pathname
    .split('/')
    .map((segment) => (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)
      || /^\d+$/.test(segment)
      ? ':id'
      : segment))
    .join('/');
  url.search = '';
  url.hash = '';

  return { ...event, url: url.toString() };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Analytics beforeSend={sanitizeAnalyticsEvent} />
  </StrictMode>
);
