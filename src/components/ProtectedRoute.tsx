import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

// Leitet nicht berechtigte Benutzer weiter und prüft die erforderliche Zustimmung.
export function ProtectedRoute() {
  const { user, isAdmin, loading, signOut } = useAuth();
  const location = useLocation();
  const userId = user?.id;
  const [termsRequired, setTermsRequired] = useState<boolean | null>(null);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;

    if (!userId || isAdmin) {
      setTermsRequired(false);
      setTermsError(null);
      return () => {
        active = false;
      };
    }

    setTermsRequired(null);
    setTermsError(null);

    const checkAcceptance = async () => {
      try {
        const { data, error } = await supabase.rpc('has_current_agb_acceptance');
        if (!active) return;
        if (error) {
          setTermsError('Die AGB-Zustimmung konnte nicht geprüft werden. Bitte versuchen Sie es erneut.');
          return;
        }
        setTermsRequired(data !== true);
      } catch {
        if (active) {
          setTermsError('Die AGB-Zustimmung konnte nicht geprüft werden. Bitte versuchen Sie es erneut.');
        }
      }
    };

    void checkAcceptance();
    return () => {
      active = false;
    };
  }, [userId, isAdmin, location.pathname, retry]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-12 h-12 animate-spin text-petrol-600" />
        <p className="text-sm text-anthracite-600">
          Einen Moment, wir melden Sie an …
        </p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (!isAdmin && termsError) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md text-center">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto mb-3" />
          <p className="text-dark-blue-900 font-semibold">{termsError}</p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => setRetry((current) => current + 1)}
              className="px-4 py-2 rounded-lg bg-petrol-600 text-white hover:bg-petrol-700"
            >
              Erneut prüfen
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="px-4 py-2 rounded-lg border border-anthracite-300 text-anthracite-700 hover:bg-anthracite-50"
            >
              Abmelden
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin && termsRequired === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-petrol-600" />
      </div>
    );
  }

  if (!isAdmin && termsRequired && location.pathname !== '/agb-zustimmung') {
    return <Navigate to="/agb-zustimmung" replace state={{ from: location.pathname }} />;
  }

  if (!isAdmin && !termsRequired && location.pathname === '/agb-zustimmung') {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
