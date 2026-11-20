import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Mail,
  Building2,
  Lock,
  Save,
  Loader2,
  CheckCircle,
  AlertCircle,
  Eye,
  EyeOff,
  LogOut,
  Phone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

interface Profile {
  id: string;
  full_name: string | null;
  company_name: string | null;
  phone: string | null;
  email: string | null;
}

type AlertType = { type: 'success' | 'error'; message: string } | null;

export function Profile() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  // Profile state
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileAlert, setProfileAlert] = useState<AlertType>(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordAlert, setPasswordAlert] = useState<AlertType>(null);

  // Logout
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (user) loadProfile();
  }, [user]);

  const loadProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user!.id)
        .maybeSingle();
      if (error) throw error;
      setProfile(data);
      setFullName(data?.full_name || '');
      setCompanyName(data?.company_name || '');
      setPhone(data?.phone || '');
    } catch (err) {
      console.error('Error loading profile:', err);
    } finally {
      setLoadingProfile(false);
    }
  };

  // ── Save Profile ──────────────────────────────────────────────────────
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileAlert(null);
    try {
      const { error } = await supabase
        .from('profiles')
        .upsert({
          id: user!.id,
          full_name: fullName.trim() || null,
          company_name: companyName.trim() || null,
          phone: phone.trim() || null,
        });
      if (error) throw error;
      setProfileAlert({ type: 'success', message: 'Profil erfolgreich gespeichert.' });
      setTimeout(() => setProfileAlert(null), 4000);
    } catch {
      setProfileAlert({ type: 'error', message: 'Speichern fehlgeschlagen. Bitte versuchen Sie es erneut.' });
    } finally {
      setSavingProfile(false);
    }
  };

  // ── Change Password ───────────────────────────────────────────────────
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordAlert(null);

    if (newPassword.length < 8) {
      setPasswordAlert({ type: 'error', message: 'Das neue Passwort muss mindestens 8 Zeichen lang sein.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordAlert({ type: 'error', message: 'Die Passwörter stimmen nicht überein.' });
      return;
    }

    setSavingPassword(true);
    try {
      // Re-authenticate first by signing in again
      const { error: reAuthError } = await supabase.auth.signInWithPassword({
        email: user!.email!,
        password: currentPassword,
      });
      if (reAuthError) {
        setPasswordAlert({ type: 'error', message: 'Das aktuelle Passwort ist falsch.' });
        setSavingPassword(false);
        return;
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setPasswordAlert({ type: 'success', message: 'Passwort erfolgreich geändert.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordAlert(null), 5000);
    } catch {
      setPasswordAlert({ type: 'error', message: 'Passwort konnte nicht geändert werden. Bitte versuchen Sie es erneut.' });
    } finally {
      setSavingPassword(false);
    }
  };

  // ── Logout ────────────────────────────────────────────────────────────
  const handleLogout = async () => {
    setLoggingOut(true);
    await signOut();
    navigate('/login');
  };

  if (loadingProfile) {
    return (
      <div className="min-h-screen bg-anthracite-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-petrol-600" />
      </div>
    );
  }

  const passwordStrength = (pw: string) => {
    if (!pw) return null;
    if (pw.length < 6) return { label: 'Zu kurz', color: 'bg-red-400', width: 'w-1/4' };
    if (pw.length < 8) return { label: 'Schwach', color: 'bg-orange-400', width: 'w-2/4' };
    if (pw.length < 12 || !/[0-9]/.test(pw) || !/[A-Z]/.test(pw))
      return { label: 'Mittel', color: 'bg-yellow-400', width: 'w-3/4' };
    return { label: 'Stark', color: 'bg-green-500', width: 'w-full' };
  };
  const strength = passwordStrength(newPassword);

  return (
    <div className="min-h-screen bg-anthracite-50">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-dark-blue-900">Mein Profil</h1>
            <p className="text-anthracite-600 mt-1">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex items-center gap-2 px-4 py-2 border border-anthracite-200 rounded-lg text-anthracite-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors text-sm"
          >
            {loggingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
            Abmelden
          </button>
        </div>

        <div className="space-y-6">

          {/* ── Profil-Daten ────────────────────────────────────────── */}
          <div className="bg-white rounded-xl border border-anthracite-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-anthracite-100 flex items-center gap-3">
              <div className="w-10 h-10 bg-petrol-100 rounded-full flex items-center justify-center">
                <User className="w-5 h-5 text-petrol-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-dark-blue-900">Persönliche Daten</h2>
                <p className="text-sm text-anthracite-500">Name, Firma und Telefonnummer</p>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-5">
              {profileAlert && (
                <div className={`flex items-center gap-2 p-4 rounded-lg border text-sm ${
                  profileAlert.type === 'success'
                    ? 'bg-green-50 border-green-200 text-green-700'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}>
                  {profileAlert.type === 'success'
                    ? <CheckCircle className="w-4 h-4 flex-shrink-0" />
                    : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
                  {profileAlert.message}
                </div>
              )}

              {/* E-Mail (read-only) */}
              <div>
                <label className="block text-sm font-medium text-dark-blue-900 mb-1">
                  E-Mail-Adresse
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-anthracite-400" />
                  <input
                    type="email"
                    value={user?.email || ''}
                    disabled
                    className="w-full pl-10 pr-4 py-2.5 border border-anthracite-200 rounded-lg bg-anthracite-50 text-anthracite-500 cursor-not-allowed text-sm"
                  />
                </div>
                <p className="mt-1 text-xs text-anthracite-400">Die E-Mail-Adresse kann derzeit nicht geändert werden. Bitte wenden Sie sich an den Support.</p>
              </div>

              {/* Vollständiger Name */}
              <div>
                <label htmlFor="full_name" className="block text-sm font-medium text-dark-blue-900 mb-1">
                  Vollständiger Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-anthracite-400" />
                  <input
                    id="full_name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Max Mustermann"
                    className="w-full pl-10 pr-4 py-2.5 border border-anthracite-200 rounded-lg bg-white text-dark-blue-900 text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500"
                  />
                </div>
              </div>

              {/* Firmenname */}
              <div>
                <label htmlFor="company_name" className="block text-sm font-medium text-dark-blue-900 mb-1">
                  Firmenname <span className="text-anthracite-400 font-normal">(optional)</span>
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-anthracite-400" />
                  <input
                    id="company_name"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Musterfirma GmbH"
                    className="w-full pl-10 pr-4 py-2.5 border border-anthracite-200 rounded-lg bg-white text-dark-blue-900 text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500"
                  />
                </div>
              </div>

              {/* Telefon */}
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-dark-blue-900 mb-1">
                  Telefonnummer <span className="text-anthracite-400 font-normal">(optional)</span>
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-anthracite-400" />
                  <input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+49 123 456789"
                    className="w-full pl-10 pr-4 py-2.5 border border-anthracite-200 rounded-lg bg-white text-dark-blue-900 text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500"
                  />
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-petrol-600 text-white rounded-lg font-medium text-sm hover:bg-petrol-700 disabled:opacity-50 transition-colors"
                >
                  {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Änderungen speichern
                </button>
              </div>
            </form>
          </div>

          {/* ── Passwort ändern ─────────────────────────────────────── */}
          <div className="bg-white rounded-xl border border-anthracite-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-anthracite-100 flex items-center gap-3">
              <div className="w-10 h-10 bg-dark-blue-100 rounded-full flex items-center justify-center">
                <Lock className="w-5 h-5 text-dark-blue-700" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-dark-blue-900">Passwort ändern</h2>
                <p className="text-sm text-anthracite-500">Mindestens 8 Zeichen empfohlen</p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="p-6 space-y-5">
              {passwordAlert && (
                <div className={`flex items-center gap-2 p-4 rounded-lg border text-sm ${
                  passwordAlert.type === 'success'
                    ? 'bg-green-50 border-green-200 text-green-700'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}>
                  {passwordAlert.type === 'success'
                    ? <CheckCircle className="w-4 h-4 flex-shrink-0" />
                    : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
                  {passwordAlert.message}
                </div>
              )}

              {/* Aktuelles Passwort */}
              <div>
                <label htmlFor="current_pw" className="block text-sm font-medium text-dark-blue-900 mb-1">Aktuelles Passwort</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-anthracite-400" />
                  <input
                    id="current_pw"
                    type={showCurrentPw ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 border border-anthracite-200 rounded-lg bg-white text-dark-blue-900 text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500"
                  />
                  <button type="button" onClick={() => setShowCurrentPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-anthracite-400 hover:text-anthracite-600">
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Neues Passwort */}
              <div>
                <label htmlFor="new_pw" className="block text-sm font-medium text-dark-blue-900 mb-1">Neues Passwort</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-anthracite-400" />
                  <input
                    id="new_pw"
                    type={showNewPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Mindestens 8 Zeichen"
                    className="w-full pl-10 pr-10 py-2.5 border border-anthracite-200 rounded-lg bg-white text-dark-blue-900 text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500"
                  />
                  <button type="button" onClick={() => setShowNewPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-anthracite-400 hover:text-anthracite-600">
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {/* Password strength bar */}
                {strength && (
                  <div className="mt-2">
                    <div className="h-1.5 w-full bg-anthracite-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${strength.color} ${strength.width}`} />
                    </div>
                    <p className="text-xs text-anthracite-500 mt-1">Stärke: <span className="font-medium">{strength.label}</span></p>
                  </div>
                )}
              </div>

              {/* Passwort bestätigen */}
              <div>
                <label htmlFor="confirm_pw" className="block text-sm font-medium text-dark-blue-900 mb-1">Neues Passwort bestätigen</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-anthracite-400" />
                  <input
                    id="confirm_pw"
                    type={showConfirmPw ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                    className={`w-full pl-10 pr-10 py-2.5 border rounded-lg bg-white text-dark-blue-900 text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500 ${
                      confirmPassword && confirmPassword !== newPassword
                        ? 'border-red-300 focus:ring-red-400'
                        : 'border-anthracite-200'
                    }`}
                  />
                  <button type="button" onClick={() => setShowConfirmPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-anthracite-400 hover:text-anthracite-600">
                    {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && confirmPassword !== newPassword && (
                  <p className="mt-1 text-xs text-red-500">Passwörter stimmen nicht überein.</p>
                )}
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-dark-blue-900 text-white rounded-lg font-medium text-sm hover:bg-dark-blue-800 disabled:opacity-50 transition-colors"
                >
                  {savingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  Passwort ändern
                </button>
              </div>
            </form>
          </div>

          {/* ── Konto-Info ──────────────────────────────────────────── */}
          <div className="bg-anthracite-100 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-anthracite-700 mb-2">Konto-Informationen</h3>
            <dl className="space-y-1 text-xs text-anthracite-600">
              <div className="flex gap-2">
                <dt className="font-medium">Konto erstellt:</dt>
                <dd>{user?.created_at ? new Date(user.created_at).toLocaleDateString('de-DE') : '–'}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="font-medium">Letzte Anmeldung:</dt>
                <dd>{user?.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–'}</dd>
              </div>
            </dl>
          </div>

        </div>
      </div>
    </div>
  );
}
