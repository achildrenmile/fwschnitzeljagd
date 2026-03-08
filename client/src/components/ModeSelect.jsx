import { useAuth } from '../context/AuthContext';

export default function ModeSelect({ onSelect }) {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-fw-red mb-2">Feuerwehr Schnitzel Jagd</h1>
          <p className="text-gray-400">
            Willkommen, {user.username}!
            {user.fire_department_name && (
              <span className="block text-sm mt-1">{user.fire_department_name}</span>
            )}
          </p>
        </div>

        <div className="space-y-4">
          <button
            onClick={() => onSelect('participate')}
            className="w-full bg-fw-red hover:bg-fw-red-dark text-white rounded-xl p-8 transition-colors duration-200 shadow-lg"
          >
            <div className="text-4xl mb-3">&#128659;</div>
            <div className="text-2xl font-bold mb-2">An der Schnitzeljagd teilnehmen</div>
            <p className="text-red-200 text-sm">Fahrzeug auswählen und losfahren</p>
          </button>

          <button
            onClick={() => onSelect('prepare')}
            className="w-full bg-fw-gray-light hover:bg-fw-gray-lighter text-white rounded-xl p-6 transition-colors duration-200"
          >
            <div className="text-xl font-medium">&#9881;&#65039; Schnitzeljagd vorbereiten</div>
            <p className="text-gray-400 text-sm mt-1">Fragen, Fahrzeuge & Jagden verwalten</p>
          </button>

          {user.role === 'admin' && (
            <button
              onClick={() => onSelect('admin')}
              className="w-full bg-fw-gray-light hover:bg-fw-gray-lighter text-white rounded-xl p-4 transition-colors duration-200 border border-fw-gray-lighter"
            >
              <div className="text-lg font-medium">&#128274; Administration</div>
              <p className="text-gray-400 text-sm mt-1">Benutzer, Feuerwehren & System</p>
            </button>
          )}
        </div>

        <div className="mt-8 text-center">
          <button
            onClick={logout}
            className="text-gray-500 hover:text-gray-300 text-sm underline"
          >
            Abmelden
          </button>
        </div>
      </div>
    </div>
  );
}
