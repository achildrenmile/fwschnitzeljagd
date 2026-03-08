import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/Toast';

const CATEGORIES = ['Technik', 'Taktik', 'Erste Hilfe', 'Funkverkehr', 'Allgemein'];

export default function QuestionsManager() {
  const { user, apiFetch } = useAuth();
  const toast = useToast();
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [isGeneral, setIsGeneral] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    loadQuestions();
  }, []);

  async function loadQuestions() {
    try {
      const data = await apiFetch('/questions');
      setQuestions(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function addQuestion(e) {
    e.preventDefault();
    try {
      await apiFetch('/questions', {
        method: 'POST',
        body: JSON.stringify({
          text: newText,
          category: newCategory || null,
          is_general: isGeneral && user.role === 'admin',
        }),
      });
      setNewText('');
      setNewCategory('');
      setIsGeneral(false);
      toast.success('Frage hinzugefügt!');
      loadQuestions();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function updateQuestion(id) {
    try {
      await apiFetch(`/questions/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ text: editText }),
      });
      setEditingId(null);
      toast.success('Frage aktualisiert!');
      loadQuestions();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function toggleShared(question) {
    try {
      await apiFetch(`/questions/${question.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_shared: !question.is_shared }),
      });
      toast.success(question.is_shared ? 'Freigabe aufgehoben' : 'Frage freigegeben');
      loadQuestions();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function deleteQuestion(id) {
    if (!confirm('Frage wirklich löschen?')) return;
    try {
      await apiFetch(`/questions/${id}`, { method: 'DELETE' });
      toast.success('Frage gelöscht!');
      loadQuestions();
    } catch (err) {
      toast.error(err.message);
    }
  }

  const filteredQuestions = questions.filter(q => {
    if (filter === 'general') return q.fire_department_id === null;
    if (filter === 'own') return q.fire_department_id === user.fire_department_id;
    if (filter === 'shared') return q.is_shared && q.fire_department_id !== user.fire_department_id && q.fire_department_id !== null;
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-fw-red border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Fragen verwalten</h2>

      {/* Add question form */}
      <form onSubmit={addQuestion} className="card mb-6">
        <h3 className="font-bold mb-3">Neue Frage hinzufügen</h3>
        <div className="space-y-3">
          <textarea
            value={newText}
            onChange={e => setNewText(e.target.value)}
            className="input-field"
            rows={3}
            placeholder="Fragetext eingeben..."
            required
          />
          <div className="flex gap-3 flex-wrap items-center">
            <select
              value={newCategory}
              onChange={e => setNewCategory(e.target.value)}
              className="input-field w-auto"
            >
              <option value="">Kategorie (optional)</option>
              {CATEGORIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {user.role === 'admin' && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isGeneral}
                  onChange={e => setIsGeneral(e.target.checked)}
                  className="w-4 h-4"
                />
                Allgemeine Frage
              </label>
            )}

            <button type="submit" className="btn-primary py-2 px-4 ml-auto">
              Hinzufügen
            </button>
          </div>
        </div>
      </form>

      {/* Filter */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {[
          { value: 'all', label: 'Alle' },
          { value: 'general', label: 'Allgemein' },
          { value: 'own', label: 'Eigene' },
          { value: 'shared', label: 'Freigegeben' },
        ].map(f => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`px-3 py-1 rounded-full text-sm ${
              filter === f.value ? 'bg-fw-red text-white' : 'bg-fw-gray-light text-gray-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Questions list */}
      <div className="space-y-3">
        {filteredQuestions.map(q => {
          const isOwn = q.fire_department_id === user.fire_department_id;
          const isGeneralQ = q.fire_department_id === null;
          const canEdit = user.role === 'admin' || isOwn;

          return (
            <div key={q.id} className="card">
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  {editingId === q.id ? (
                    <div className="flex gap-2">
                      <textarea
                        value={editText}
                        onChange={e => setEditText(e.target.value)}
                        className="input-field flex-1"
                        rows={2}
                      />
                      <div className="flex flex-col gap-1">
                        <button onClick={() => updateQuestion(q.id)} className="btn-success py-1 px-3 text-sm">
                          &#10003;
                        </button>
                        <button onClick={() => setEditingId(null)} className="btn-secondary py-1 px-3 text-sm">
                          &#10005;
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-lg">{q.text}</p>
                  )}

                  <div className="flex gap-2 mt-2 flex-wrap">
                    {isGeneralQ && (
                      <span className="text-xs bg-blue-800 text-blue-200 px-2 py-0.5 rounded">Allgemein</span>
                    )}
                    {isOwn && !isGeneralQ && (
                      <span className="text-xs bg-green-800 text-green-200 px-2 py-0.5 rounded">Eigene</span>
                    )}
                    {!isOwn && !isGeneralQ && q.is_shared && (
                      <span className="text-xs bg-purple-800 text-purple-200 px-2 py-0.5 rounded">
                        Freigegeben von {q.fire_department_name}
                      </span>
                    )}
                    {q.category && (
                      <span className="text-xs bg-fw-gray text-gray-300 px-2 py-0.5 rounded">{q.category}</span>
                    )}
                  </div>
                </div>

                {canEdit && editingId !== q.id && (
                  <div className="flex gap-1 shrink-0">
                    {isOwn && !isGeneralQ && (
                      <button
                        onClick={() => toggleShared(q)}
                        className={`p-2 rounded text-sm ${q.is_shared ? 'text-green-400' : 'text-gray-500'}`}
                        title={q.is_shared ? 'Freigabe aufheben' : 'Für andere freigeben'}
                      >
                        {q.is_shared ? '&#128275;' : '&#128274;'}
                      </button>
                    )}
                    <button
                      onClick={() => { setEditingId(q.id); setEditText(q.text); }}
                      className="p-2 text-gray-400 hover:text-white"
                      title="Bearbeiten"
                    >
                      &#9998;
                    </button>
                    <button
                      onClick={() => deleteQuestion(q.id)}
                      className="p-2 text-gray-400 hover:text-red-500"
                      title="Löschen"
                    >
                      &#128465;
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filteredQuestions.length === 0 && (
          <p className="text-gray-400 text-center py-8">Keine Fragen in dieser Kategorie.</p>
        )}
      </div>
    </div>
  );
}
