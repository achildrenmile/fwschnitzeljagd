import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/Toast';

export default function VehiclesManager() {
  const { user, apiFetch } = useAuth();
  const toast = useToast();
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');

  useEffect(() => {
    loadVehicles();
  }, []);

  async function loadVehicles() {
    try {
      const data = await apiFetch('/vehicles');
      setVehicles(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function addVehicle(e) {
    e.preventDefault();
    try {
      await apiFetch('/vehicles', {
        method: 'POST',
        body: JSON.stringify({ name: newName }),
      });
      setNewName('');
      toast.success('Fahrzeug hinzugefügt!');
      loadVehicles();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function updateVehicle(id) {
    try {
      await apiFetch(`/vehicles/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: editName }),
      });
      setEditingId(null);
      toast.success('Fahrzeug aktualisiert!');
      loadVehicles();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function deleteVehicle(id) {
    if (!confirm('Fahrzeug wirklich löschen?')) return;
    try {
      await apiFetch(`/vehicles/${id}`, { method: 'DELETE' });
      toast.success('Fahrzeug gelöscht!');
      loadVehicles();
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-fw-red border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Fahrzeuge verwalten</h2>

      {/* Add vehicle */}
      <form onSubmit={addVehicle} className="card mb-6">
        <h3 className="font-bold mb-3">Neues Fahrzeug</h3>
        <div className="flex gap-3">
          <input
            value={newName}
            onChange={e => setNewName(e.target.value)}
            className="input-field flex-1"
            placeholder='z.B. "TLF-A 2000", "KLF", "RLFA 2000"'
            required
          />
          <button type="submit" className="btn-primary py-2 px-4 shrink-0">
            Hinzufügen
          </button>
        </div>
      </form>

      {/* Vehicle list */}
      <div className="space-y-3">
        {vehicles.map(v => (
          <div key={v.id} className="card flex items-center gap-3">
            <div className="text-2xl">&#128659;</div>

            {editingId === v.id ? (
              <div className="flex gap-2 flex-1">
                <input
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  className="input-field flex-1"
                />
                <button onClick={() => updateVehicle(v.id)} className="btn-success py-1 px-3 text-sm">
                  &#10003;
                </button>
                <button onClick={() => setEditingId(null)} className="btn-secondary py-1 px-3 text-sm">
                  &#10005;
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1">
                  <h3 className="font-bold text-lg">{v.name}</h3>
                  {v.fire_department_name && (
                    <p className="text-sm text-gray-400">{v.fire_department_name}</p>
                  )}
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => { setEditingId(v.id); setEditName(v.name); }}
                    className="p-2 text-gray-400 hover:text-white"
                    title="Bearbeiten"
                  >
                    &#9998;
                  </button>
                  <button
                    onClick={() => deleteVehicle(v.id)}
                    className="p-2 text-gray-400 hover:text-red-500"
                    title="Löschen"
                  >
                    &#128465;
                  </button>
                </div>
              </>
            )}
          </div>
        ))}

        {vehicles.length === 0 && (
          <p className="text-gray-400 text-center py-8">
            Noch keine Fahrzeuge angelegt. Füge dein erstes Fahrzeug hinzu!
          </p>
        )}
      </div>
    </div>
  );
}
