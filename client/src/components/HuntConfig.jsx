import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/Toast';
import HuntStationPlacer from './HuntStationPlacer';

export default function HuntConfig() {
  const { user, apiFetch } = useAuth();
  const toast = useToast();

  const [hunts, setHunts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState('list'); // list, create, configure, stations
  const [currentHunt, setCurrentHunt] = useState(null);

  // Create form
  const [name, setName] = useState('');
  const [questionsPerVehicle, setQuestionsPerVehicle] = useState(3);
  const [ownPct, setOwnPct] = useState(50);

  // Vehicles
  const [departments, setDepartments] = useState([]);
  const [allVehicles, setAllVehicles] = useState([]);
  const [selectedVehicles, setSelectedVehicles] = useState([]);

  useEffect(() => {
    loadHunts();
  }, []);

  async function loadHunts() {
    try {
      const data = await apiFetch('/hunts');
      setHunts(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadDepartmentsAndVehicles() {
    try {
      const [depts, vehs] = await Promise.all([
        apiFetch('/departments'),
        apiFetch('/vehicles'),
      ]);
      setDepartments(depts);
      setAllVehicles(vehs);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function createHunt(e) {
    e.preventDefault();
    try {
      const hunt = await apiFetch('/hunts', {
        method: 'POST',
        body: JSON.stringify({
          name,
          questions_per_vehicle: questionsPerVehicle,
          own_question_percentage: ownPct,
        }),
      });
      setCurrentHunt(hunt);
      await loadDepartmentsAndVehicles();
      setStep('configure');
      toast.success('Schnitzeljagd erstellt!');
    } catch (err) {
      toast.error(err.message);
    }
  }

  function toggleVehicle(vehicle) {
    setSelectedVehicles(prev => {
      const exists = prev.find(v => v.vehicle_id === vehicle.id);
      if (exists) {
        return prev.filter(v => v.vehicle_id !== vehicle.id);
      }
      return [...prev, {
        vehicle_id: vehicle.id,
        fire_department_id: vehicle.fire_department_id,
      }];
    });
  }

  async function saveVehicles() {
    if (selectedVehicles.length === 0) {
      toast.error('Mindestens ein Fahrzeug muss ausgewählt werden');
      return;
    }
    try {
      await apiFetch(`/hunts/${currentHunt.id}/vehicles`, {
        method: 'POST',
        body: JSON.stringify({ vehicles: selectedVehicles }),
      });
      toast.success('Fahrzeuge gespeichert!');
      setStep('stations');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function startHunt(huntId) {
    try {
      await apiFetch(`/hunts/${huntId}/start`, { method: 'POST' });
      toast.success('Schnitzeljagd gestartet!');
      loadHunts();
      setStep('list');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function deleteHunt(huntId) {
    if (!confirm('Schnitzeljagd wirklich löschen?')) return;
    try {
      await apiFetch(`/hunts/${huntId}`, { method: 'DELETE' });
      toast.success('Schnitzeljagd gelöscht!');
      loadHunts();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function configureExisting(hunt) {
    setCurrentHunt(hunt);
    await loadDepartmentsAndVehicles();
    setStep('configure');
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-fw-red border-t-transparent rounded-full" />
      </div>
    );
  }

  // Station Placer
  if (step === 'stations') {
    return (
      <HuntStationPlacer
        hunt={currentHunt}
        selectedVehicles={selectedVehicles}
        allVehicles={allVehicles}
        onDone={() => { setStep('list'); loadHunts(); }}
        onBack={() => setStep('configure')}
      />
    );
  }

  // Configure vehicles
  if (step === 'configure') {
    const groupedByDept = {};
    allVehicles.forEach(v => {
      if (!groupedByDept[v.fire_department_id]) {
        groupedByDept[v.fire_department_id] = {
          name: v.fire_department_name,
          vehicles: [],
        };
      }
      groupedByDept[v.fire_department_id].vehicles.push(v);
    });

    return (
      <div>
        <button onClick={() => setStep('list')} className="text-gray-400 hover:text-white mb-4 text-sm">
          &#8592; Zurück zur Liste
        </button>
        <h2 className="text-2xl font-bold mb-2">Fahrzeuge auswählen</h2>
        <p className="text-gray-400 mb-6">{currentHunt?.name}</p>

        <div className="space-y-6 mb-6">
          {Object.entries(groupedByDept).map(([deptId, dept]) => (
            <div key={deptId} className="card">
              <h3 className="font-bold text-lg mb-3">{dept.name}</h3>
              <div className="space-y-2">
                {dept.vehicles.map(v => {
                  const isSelected = selectedVehicles.some(sv => sv.vehicle_id === v.id);
                  return (
                    <button
                      key={v.id}
                      onClick={() => toggleVehicle(v)}
                      className={`w-full text-left p-3 rounded-lg transition-colors ${
                        isSelected
                          ? 'bg-fw-red/20 border border-fw-red'
                          : 'bg-fw-gray hover:bg-fw-gray-lighter border border-transparent'
                      }`}
                    >
                      <span className="mr-2">{isSelected ? '&#9745;' : '&#9744;'}</span>
                      &#128659; {v.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-3">
          <button onClick={saveVehicles} className="btn-primary flex-1">
            Weiter zu Stationen ({selectedVehicles.length} Fahrzeuge)
          </button>
        </div>
      </div>
    );
  }

  // Create form
  if (step === 'create') {
    return (
      <div>
        <button onClick={() => setStep('list')} className="text-gray-400 hover:text-white mb-4 text-sm">
          &#8592; Zurück
        </button>
        <h2 className="text-2xl font-bold mb-6">Neue Schnitzeljagd erstellen</h2>

        <form onSubmit={createHunt} className="card space-y-6">
          <div>
            <label className="block text-sm font-medium mb-1">Name</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              className="input-field"
              placeholder="z.B. Frühjahrsübung 2025"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">
              Aufgaben pro Fahrzeug: {questionsPerVehicle}
            </label>
            <input
              type="range"
              min={1}
              max={20}
              value={questionsPerVehicle}
              onChange={e => setQuestionsPerVehicle(parseInt(e.target.value))}
              className="w-full accent-fw-red"
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>1</span>
              <span>20</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">
              Anteil eigener Fragen: {ownPct}%
            </label>
            <input
              type="range"
              min={0}
              max={100}
              step={10}
              value={ownPct}
              onChange={e => setOwnPct(parseInt(e.target.value))}
              className="w-full accent-fw-red"
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>0% (nur allgemein)</span>
              <span>100% (nur eigene)</span>
            </div>
          </div>

          <button type="submit" className="btn-primary w-full text-lg">
            Erstellen und weiter
          </button>
        </form>
      </div>
    );
  }

  // Hunt list
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">Schnitzeljagden</h2>
        <button onClick={() => setStep('create')} className="btn-primary py-2 px-4">
          + Neue Jagd
        </button>
      </div>

      <div className="space-y-3">
        {hunts.map(h => (
          <div key={h.id} className="card">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-lg">{h.name}</h3>
                <div className="flex gap-2 mt-1">
                  <span className={`text-xs px-2 py-0.5 rounded ${
                    h.status === 'active' ? 'bg-green-800 text-green-200' :
                    h.status === 'finished' ? 'bg-gray-700 text-gray-300' :
                    'bg-yellow-800 text-yellow-200'
                  }`}>
                    {h.status === 'draft' ? 'Entwurf' : h.status === 'active' ? 'Aktiv' : 'Beendet'}
                  </span>
                  <span className="text-xs text-gray-400">
                    {h.questions_per_vehicle} Aufgaben/Fahrzeug
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                {h.status === 'draft' && (
                  <>
                    <button
                      onClick={() => configureExisting(h)}
                      className="btn-secondary py-1 px-3 text-sm"
                    >
                      Konfigurieren
                    </button>
                    <button
                      onClick={() => startHunt(h.id)}
                      className="btn-success py-1 px-3 text-sm"
                    >
                      Starten
                    </button>
                  </>
                )}
                <button
                  onClick={() => deleteHunt(h.id)}
                  className="p-2 text-gray-400 hover:text-red-500 text-sm"
                >
                  &#128465;
                </button>
              </div>
            </div>
          </div>
        ))}

        {hunts.length === 0 && (
          <p className="text-gray-400 text-center py-8">
            Noch keine Schnitzeljagden. Erstelle deine erste!
          </p>
        )}
      </div>
    </div>
  );
}
