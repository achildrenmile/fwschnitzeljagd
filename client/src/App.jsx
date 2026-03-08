import { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import Login from './components/Login';
import Register from './components/Register';
import ModeSelect from './components/ModeSelect';
import TabletView from './components/TabletView';
import CommandView from './components/CommandView';
import QuestionsManager from './components/QuestionsManager';
import VehiclesManager from './components/VehiclesManager';
import HuntConfig from './components/HuntConfig';
import AdminPanel from './components/AdminPanel';

function AppContent() {
  const { user, loading } = useAuth();
  const [authMode, setAuthMode] = useState('login');
  const [mode, setMode] = useState(null); // null, 'participate', 'prepare', 'admin'
  const [prepareTab, setPrepareTab] = useState('hunts');
  const [commandHuntId, setCommandHuntId] = useState(null);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-16 h-16 border-4 border-fw-red border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-gray-400">Lade...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    if (authMode === 'register') {
      return <Register onSwitch={() => setAuthMode('login')} />;
    }
    return <Login onSwitch={() => setAuthMode('register')} />;
  }

  // Command view (Übungsleitung)
  if (commandHuntId) {
    return (
      <CommandView
        huntId={commandHuntId}
        onBack={() => setCommandHuntId(null)}
      />
    );
  }

  // Tablet (participate) mode
  if (mode === 'participate') {
    return <TabletView onBack={() => setMode(null)} />;
  }

  // No mode selected
  if (!mode) {
    return <ModeSelect onSelect={setMode} />;
  }

  // Prepare mode or Admin mode
  const tabs = mode === 'admin'
    ? [{ id: 'admin', label: 'Administration' }]
    : [
        { id: 'hunts', label: 'Schnitzeljagden' },
        { id: 'questions', label: 'Fragen' },
        { id: 'vehicles', label: 'Fahrzeuge' },
      ];

  return (
    <div className="min-h-screen">
      {/* Navigation */}
      <nav className="bg-fw-gray-light border-b border-fw-gray-lighter">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setMode(null)}
                className="text-fw-red font-bold text-lg hover:text-fw-red-light"
              >
                &#128659; FW Schnitzel Jagd
              </button>
            </div>

            <div className="flex gap-1">
              {tabs.map(t => (
                <button
                  key={t.id}
                  onClick={() => setPrepareTab(t.id)}
                  className={`px-3 py-2 rounded text-sm ${
                    prepareTab === t.id
                      ? 'bg-fw-red text-white'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setMode(null)}
              className="text-gray-400 hover:text-white text-sm"
            >
              &#8592; Zurück
            </button>
          </div>
        </div>
      </nav>

      {/* Content */}
      <main className="max-w-6xl mx-auto p-4">
        {prepareTab === 'hunts' && mode === 'prepare' && <HuntConfig />}
        {prepareTab === 'questions' && <QuestionsManager />}
        {prepareTab === 'vehicles' && <VehiclesManager />}
        {prepareTab === 'admin' && mode === 'admin' && <AdminPanel />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
