import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/Toast';

export default function Login({ onSwitch }) {
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const toast = useToast();

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await login(username, code.toUpperCase());
      toast.success('Erfolgreich angemeldet!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="card max-w-md w-full">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-fw-red mb-2">Feuerwehr Schnitzel Jagd</h1>
          <p className="text-gray-400">Anmelden</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Benutzername</label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="input-field"
              placeholder="Benutzername eingeben"
              required
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Sicherheitscode</label>
            <input
              type="password"
              value={code}
              onChange={e => setCode(e.target.value)}
              className="input-field font-mono tracking-widest"
              placeholder="8-stelliger Code"
              required
              maxLength={8}
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full text-lg"
          >
            {loading ? 'Anmelden...' : 'Anmelden'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={onSwitch}
            className="text-gray-400 hover:text-white underline text-sm"
          >
            Neues Konto erstellen
          </button>
        </div>
      </div>
    </div>
  );
}
