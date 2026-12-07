import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle, FileCheck, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { CURRENT_AGB_VERSION } from '../lib/legal';

type CustomerType = 'b2b' | 'b2c';

export function AgbAcceptance() {
  const { user, signOut } = useAuth();
  const userId = user?.id;
  const location = useLocation();
  const navigate = useNavigate();
  const [customerType, setCustomerType] = useState<CustomerType | null>(null);
  const [loading, setLoading] = useState(true);
  const [acceptChecked, setAcceptChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;

    const loadCustomerType = async () => {
      if (!userId) return;
      setLoading(true);
      setError(null);

      try {
        const { data, error: profileError } = await supabase
          .from('profiles')
          .select('customer_type')
          .eq('id', userId)
          .single();

        if (!active) return;
        if (profileError) {
          setError('Ihre Kundenart konnte nicht geladen werden. Bitte versuchen Sie es erneut.');
        } else if (data?.customer_type === 'b2b' || data?.customer_type === 'b2c') {
          setCustomerType(data.customer_type);
        } else {
          setCustomerType(null);
        }
      } catch {
        if (active) {
          setError('Ihre Kundenart konnte nicht geladen werden. Bitte versuchen Sie es erneut.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadCustomerType();
    return () => {
      active = false;
    };
  }, [userId, retry]);

  const handleAccept = async () => {
    if (!acceptChecked || !customerType) return;
    setSaving(true);
    setError(null);

    try {
      const { error: acceptanceError } = await supabase.rpc('accept_current_agb');
      if (acceptanceError) {
        setError('Ihre Zustimmung konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.');
        return;
      }
      const requestedPath = (location.state as { from?: unknown } | null)?.from;
      const destination = typeof requestedPath === 'string'
        && requestedPath.startsWith('/')
        && !requestedPath.startsWith('//')
        ? requestedPath
        : '/dashboard';
      navigate(destination, { replace: true });
    } catch {
      setError('Ihre Zustimmung konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.');
    } finally {
      setSaving(false);
    }
  };

  const termsPath = customerType === 'b2b'
    ? '/rechtliches/agb-b2b.html'
    : '/rechtliches/agb-b2c.html';
  const customerLabel = customerType === 'b2b' ? 'Geschäftskunden (B2B)' : 'Verbraucher (B2C)';

  return (
    <div className="min-h-screen bg-anthracite-50 px-4 py-10">
      <div className="mx-auto max-w-4xl rounded-xl border border-anthracite-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-3">
          <FileCheck className="mt-1 h-8 w-8 shrink-0 text-petrol-600" />
          <div>
            <h1 className="text-2xl font-bold text-dark-blue-900">AGB lesen und bestätigen</h1>
            <p className="mt-1 text-sm text-anthracite-600">
              Vor der ersten Nutzung unserer geschützten Dienste ist Ihre einmalige Zustimmung erforderlich.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-petrol-600" />
          </div>
        ) : error && !customerType ? (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <p>{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setRetry((current) => current + 1)}
              className="mt-3 rounded-lg bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-800"
            >
              Erneut versuchen
            </button>
          </div>
        ) : !customerType ? (
          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-5">
            <h2 className="font-semibold text-dark-blue-900">Kundenart wird noch zugeordnet</h2>
            <p className="mt-2 text-sm text-anthracite-700">
              Wir legen fest, welche AGB-Fassung für Sie gilt. Sobald die Zuordnung abgeschlossen ist,
              können Sie sie hier erneut prüfen. Bis zur Zustimmung bleiben die geschützten Dienste gesperrt.
            </p>
            <button
              type="button"
              onClick={() => setRetry((current) => current + 1)}
              className="mt-4 rounded-lg border border-anthracite-300 px-4 py-2 text-sm font-medium text-dark-blue-900 hover:bg-white"
            >
              Zuordnung erneut prüfen
            </button>
          </div>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-dark-blue-900">Vertragsfassung: {customerLabel}</p>
              <span className="text-xs text-anthracite-500">AGB-Version {CURRENT_AGB_VERSION}</span>
            </div>
            <iframe
              title={`AGB für ${customerLabel}`}
              src={termsPath}
              className="mt-3 h-[55vh] min-h-[360px] w-full rounded-lg border border-anthracite-200"
            />
            <a
              href={termsPath}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm text-petrol-700 underline hover:text-petrol-900"
            >
              AGB in einem neuen Tab öffnen
            </a>

            <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-lg border border-anthracite-200 p-4">
              <input
                type="checkbox"
                checked={acceptChecked}
                onChange={(event) => setAcceptChecked(event.target.checked)}
                className="mt-1 h-4 w-4 accent-petrol-600"
              />
              <span className="text-sm text-dark-blue-900">
                Ich habe die für mich geltenden AGB gelesen und akzeptiere sie.
              </span>
            </label>

            {error && (
              <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
                <AlertCircle className="h-5 w-5 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-2 rounded-lg border border-anthracite-300 px-4 py-2 text-sm text-anthracite-700 hover:bg-anthracite-50"
              >
                <LogOut className="h-4 w-4" />
                Abmelden
              </button>
              <button
                type="button"
                onClick={() => void handleAccept()}
                disabled={!acceptChecked || saving}
                className="inline-flex items-center gap-2 rounded-lg bg-petrol-600 px-5 py-2.5 font-medium text-white hover:bg-petrol-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {saving ? 'Wird gespeichert …' : 'AGB akzeptieren'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
