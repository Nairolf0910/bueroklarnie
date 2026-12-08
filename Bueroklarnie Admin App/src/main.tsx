import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { AlertCircle, Loader2, LockKeyhole } from 'lucide-react';
import App from './App';
import './browser-api';
import './styles.css';

// Hält den Desktop-Tresor gesperrt, bis das Passwort erfolgreich geprüft wurde.
function VaultGate() {
  const [ready, setReady] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!window.adminApi.isDesktop) {
      setUnlocked(true);
      setReady(true);
      return;
    }
    window.adminApi.vaultStatus()
      .then((exists) => {
        setConfigured(exists);
        setReady(true);
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'Tresorstatus konnte nicht geprüft werden.');
        setReady(true);
      });
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!configured && password !== confirmation) {
      setError('Die beiden Passwörter stimmen nicht überein.');
      return;
    }
    if (!configured && password.length < 12) {
      setError('Bitte verwenden Sie mindestens 12 Zeichen.');
      return;
    }
    setBusy(true);
    try {
      if (configured) await window.adminApi.unlockVault(password);
      else {
        await window.adminApi.setupVault(password);
        setConfigured(true);
      }
      setPassword('');
      setConfirmation('');
      setUnlocked(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Tresor konnte nicht geöffnet werden.');
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return <main className="screen-center"><Loader2 className="spin" /> <span>Tresor wird geprüft...</span></main>;
  }
  if (unlocked) return <App />;

  return (
    <main className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="brand-mark"><LockKeyhole /></div>
        <h1>{configured ? 'Lokalen Tresor entsperren' : 'Lokalen Tresor einrichten'}</h1>
        <p>
          {configured
            ? 'Geben Sie das Tresorpasswort ein. Anschließend melden Sie sich mit Ihrem Admin-Konto an.'
            : 'Legen Sie ein Passwort mit mindestens 12 Zeichen fest. Es wird bei jedem App-Start abgefragt.'}
        </p>
        {error && <div className="error"><AlertCircle /> {error}</div>}
        <label>Tresorpasswort
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={configured ? 'current-password' : 'new-password'}
            required
            minLength={configured ? undefined : 12}
          />
        </label>
        {!configured && (
          <label>Passwort wiederholen
            <input
              type="password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="new-password"
              required
              minLength={12}
            />
          </label>
        )}
        <button className="primary" disabled={busy}>
          {busy ? <Loader2 className="spin" /> : <LockKeyhole />}
          {configured ? 'Tresor entsperren' : 'Tresor einrichten'}
        </button>
        <p className="security-note">
          Ohne dieses Passwort können Tresordateien nicht entschlüsselt werden. Bewahren Sie es sicher auf.
        </p>
      </form>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <VaultGate />
  </React.StrictMode>,
);
