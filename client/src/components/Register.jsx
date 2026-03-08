import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/Toast';

export default function Register({ onSwitch }) {
  const [step, setStep] = useState(1); // 1: form, 2: show code, 3: confirm code
  const [username, setUsername] = useState('');
  const [fwName, setFwName] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [loading, setLoading] = useState(false);
  const { register, confirmRegister } = useAuth();
  const toast = useToast();

  async function handleRegister(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await register(username, fwName);
      setGeneratedCode(data.code);
      setStep(2);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await confirmRegister(username, fwName, generatedCode, confirmCode.toUpperCase());
      toast.success('Konto erfolgreich erstellt!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (step === 2) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-md w-full text-center">
          <div className="text-6xl mb-4">&#9888;&#65039;</div>
          <h2 className="text-2xl font-bold text-yellow-400 mb-4">WICHTIG!</h2>
          <p className="text-gray-300 mb-6">
            Notiere dir diesen Code JETZT! Er ist dein einziger Zugang.
            Er kann NICHT wiederhergestellt werden!
          </p>

          <div className="bg-black rounded-xl p-6 mb-6">
            <p className="text-sm text-gray-400 mb-2">Dein Sicherheitscode:</p>
            <p className="text-4xl font-mono font-bold text-fw-red tracking-[0.3em]">
              {generatedCode}
            </p>
          </div>

          <button
            onClick={() => setStep(3)}
            className="btn-primary w-full text-lg"
          >
            Code notiert - weiter
          </button>
        </div>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-md w-full">
          <h2 className="text-xl font-bold mb-4 text-center">Code bestätigen</h2>
          <p className="text-gray-400 text-center mb-6">
            Gib deinen notierten Sicherheitscode zur Bestätigung ein:
          </p>

          <form onSubmit={handleConfirm} className="space-y-4">
            <input
              type="text"
              value={confirmCode}
              onChange={e => setConfirmCode(e.target.value.toUpperCase())}
              className="input-field text-center font-mono text-2xl tracking-[0.3em]"
              placeholder="CODE"
              required
              maxLength={8}
              autoComplete="off"
            />

            <button
              type="submit"
              disabled={loading || confirmCode.length !== 8}
              className="btn-primary w-full text-lg"
            >
              {loading ? 'Erstelle Konto...' : 'Konto erstellen'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="card max-w-md w-full">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-fw-red mb-2">Feuerwehr Schnitzel Jagd</h1>
          <p className="text-gray-400">Neues Konto erstellen</p>
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Feuerwehr-Name</label>
            <input
              type="text"
              value={fwName}
              onChange={e => setFwName(e.target.value)}
              className="input-field"
              placeholder="z.B. FF Musterstadt"
              required
            />
            <p className="text-xs text-gray-500 mt-1">
              Wird angelegt oder einer bestehenden Feuerwehr zugeordnet
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Benutzername</label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="input-field"
              placeholder="Benutzername wählen"
              required
              minLength={3}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full text-lg"
          >
            {loading ? 'Wird erstellt...' : 'Weiter'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={onSwitch}
            className="text-gray-400 hover:text-white underline text-sm"
          >
            Bereits ein Konto? Anmelden
          </button>
        </div>
      </div>
    </div>
  );
}
