import { useState, useEffect } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

export function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    const handleOffline = () => setIsOnline(false);
    const handleOnline = () => {
      setIsOnline(true);
      // Kurz "Wieder verbunden" anzeigen, dann ausblenden
      setShowReconnected(true);
      setTimeout(() => setShowReconnected(false), 3000);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (isOnline && !showReconnected) return null;

  return (
    <div
      className={`fixed top-0 left-0 right-0 z-[9999] flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium transition-all ${
        !isOnline
          ? 'bg-red-600 text-white'
          : 'bg-green-600 text-white'
      }`}
      style={{ paddingTop: `calc(env(safe-area-inset-top) + 0.625rem)` }}
    >
      {!isOnline ? (
        <><WifiOff className="w-4 h-4 flex-shrink-0" /> Keine Internetverbindung – Bitte prüfen Sie Ihre Verbindung.</>
      ) : (
        <><Wifi className="w-4 h-4 flex-shrink-0" /> Wieder verbunden!</>
      )}
    </div>
  );
}
