import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FileCheck, Mail, AlertCircle, CheckCircle, ArrowLeft, Timer } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0); // Sekunden bis erneuter Versuch erlaubt

  // Countdown-Timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/passwort-zuruecksetzen`,
      });
      if (error) throw error;
      setSent(true);
      setCooldown(60); // 60 Sekunden Sperre nach Absenden
    } catch {
      setError('Ein Fehler ist aufgetreten. Bitte überprüfen Sie die E-Mail-Adresse.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setError(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/passwort-zuruecksetzen`,
      });
      if (error) throw error;
      setCooldown(60);
    } catch {
      setError('Erneutes Senden fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-anthracite-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Link to="/" className="flex items-center justify-center gap-2">
          <FileCheck className="w-10 h-10 text-petrol-600" />
          <span className="text-2xl font-bold text-dark-blue-900">BüroKlarNie</span>
        </Link>
        <h2 className="mt-6 text-center text-3xl font-bold text-dark-blue-900">
          Passwort zurücksetzen
        </h2>
        <p className="mt-2 text-center text-sm text-anthracite-600">
          Geben Sie Ihre E-Mail-Adresse ein. Wir senden Ihnen einen Link zum Zurücksetzen.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 border border-anthracite-100">

          {sent ? (
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <h3 className="text-lg font-semibold text-dark-blue-900 mb-2">E-Mail gesendet!</h3>
              <p className="text-sm text-anthracite-600 mb-6">
                Wir haben einen Reset-Link an <strong>{email}</strong> gesendet.
                Bitte prüfen Sie auch Ihren Spam-Ordner.
              </p>

              {/* Erneut senden mit Cooldown */}
              <div className="mb-6">
                {cooldown > 0 ? (
                  <div className="inline-flex items-center gap-2 text-sm text-anthracite-500">
                    <Timer className="w-4 h-4" />
                    Erneut senden in <span className="font-semibold tabular-nums">{cooldown}s</span>
                  </div>
                ) : (
                  <button
                    onClick={handleResend}
                    disabled={loading}
                    className="text-sm text-petrol-600 hover:text-petrol-700 font-medium underline underline-offset-2 disabled:opacity-50"
                  >
                    {loading ? 'Wird gesendet...' : 'Keine E-Mail erhalten? Erneut senden'}
                  </button>
                )}
                {error && (
                  <p className="mt-2 text-sm text-red-600">{error}</p>
                )}
              </div>

              <Link
                to="/login"
                className="inline-flex items-center gap-2 text-sm text-petrol-600 hover:text-petrol-700 font-medium"
              >
                <ArrowLeft className="w-4 h-4" />
                Zurück zur Anmeldung
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <p className="text-sm">{error}</p>
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-dark-blue-900 mb-1">
                  E-Mail-Adresse
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-anthracite-400" />
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ihre@email.de"
                    className="w-full pl-10 pr-4 py-2.5 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500 text-dark-blue-900"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !email.trim() || cooldown > 0}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-petrol-600 hover:bg-petrol-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-petrol-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {cooldown > 0 ? (
                  <><Timer className="w-4 h-4" /> Bitte warten ({cooldown}s)</>
                ) : loading ? 'Wird gesendet...' : 'Reset-Link senden'}
              </button>

              <div className="text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-sm text-anthracite-600 hover:text-petrol-600 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Zurück zur Anmeldung
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
