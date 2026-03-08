import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/Toast';

export default function AdminPanel() {
  const { apiFetch } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState('stats');
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [tab]);

  async function loadData() {
    setLoading(true);
    try {
      if (tab === 'stats') {
        const data = await apiFetch('/admin/stats');
        setStats(data);
      } else if (tab === 'users') {
        const data = await apiFetch('/admin/users');
        setUsers(data);
      } else if (tab === 'departments') {
        const data = await apiFetch('/admin/departments');
        setDepartments(data);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteUser(id) {
    if (!confirm('Benutzer wirklich löschen?')) return;
    try {
      await apiFetch(`/admin/users/${id}`, { method: 'DELETE' });
      toast.success('Benutzer gelöscht!');
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function toggleRole(user) {
    const newRole = user.role === 'admin' ? 'normal' : 'admin';
    try {
      await apiFetch(`/admin/users/${user.id}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role: newRole }),
      });
      toast.success(`Rolle geändert zu ${newRole === 'admin' ? 'Administrator' : 'Normal'}`);
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function resetCode(userId) {
    if (!confirm('Neuen Sicherheitscode generieren?')) return;
    try {
      const data = await apiFetch(`/admin/users/${userId}/reset-code`, { method: 'POST' });
      toast.info(`Neuer Code: ${data.code}`);
      alert(`Neuer Sicherheitscode: ${data.code}\n\nBitte diesen Code dem Benutzer mitteilen!`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function deleteDept(id) {
    if (!confirm('Feuerwehr wirklich löschen?')) return;
    try {
      await apiFetch(`/admin/departments/${id}`, { method: 'DELETE' });
      toast.success('Feuerwehr gelöscht!');
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  }

  const tabs = [
    { id: 'stats', label: 'Übersicht' },
    { id: 'users', label: 'Benutzer' },
    { id: 'departments', label: 'Feuerwehren' },
  ];

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Administration</h2>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-fw-gray-light rounded-lg p-1">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
              tab === t.id ? 'bg-fw-red text-white' : 'text-gray-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin w-8 h-8 border-4 border-fw-red border-t-transparent rounded-full" />
        </div>
      ) : tab === 'stats' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { label: 'Feuerwehren', value: stats?.departments },
            { label: 'Benutzer', value: stats?.users },
            { label: 'Fahrzeuge', value: stats?.vehicles },
            { label: 'Fragen', value: stats?.questions },
            { label: 'Schnitzeljagden', value: stats?.hunts },
            { label: 'Aktive Jagden', value: stats?.activeHunts },
          ].map(s => (
            <div key={s.label} className="card text-center">
              <p className="text-3xl font-bold text-fw-red">{s.value || 0}</p>
              <p className="text-sm text-gray-400 mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      ) : tab === 'users' ? (
        <div className="space-y-3">
          {users.map(u => (
            <div key={u.id} className="card flex items-center gap-3">
              <div className="flex-1">
                <h3 className="font-bold">{u.username}</h3>
                <p className="text-sm text-gray-400">
                  {u.fire_department_name} &middot; {u.role === 'admin' ? 'Administrator' : 'Normal'}
                </p>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => toggleRole(u)}
                  className="btn-secondary py-1 px-2 text-xs"
                  title="Rolle ändern"
                >
                  {u.role === 'admin' ? '&#128101; Normal' : '&#128081; Admin'}
                </button>
                <button
                  onClick={() => resetCode(u.id)}
                  className="btn-secondary py-1 px-2 text-xs"
                  title="Code zurücksetzen"
                >
                  &#128273;
                </button>
                <button
                  onClick={() => deleteUser(u.id)}
                  className="p-1 text-gray-400 hover:text-red-500 text-sm"
                  title="Löschen"
                >
                  &#128465;
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {departments.map(d => (
            <div key={d.id} className="card flex items-center gap-3">
              <div className="flex-1">
                <h3 className="font-bold">{d.name}</h3>
                <p className="text-sm text-gray-400">
                  {d.user_count} Benutzer &middot; {d.vehicle_count} Fahrzeuge
                </p>
              </div>
              <button
                onClick={() => deleteDept(d.id)}
                className="p-2 text-gray-400 hover:text-red-500"
                title="Löschen"
              >
                &#128465;
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
