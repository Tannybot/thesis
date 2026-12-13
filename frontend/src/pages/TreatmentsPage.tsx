import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import api from '@/lib/api';
import { loadAllAnimals } from '@/lib/animals';
import type { Treatment, Animal, RecordPage } from '@/types';
import PageSkeleton from '@/components/ui/PageSkeleton';
import Dialog from '@/components/ui/Dialog';
import RecordPagination from '@/components/ui/RecordPagination';

const PAGE_SIZE = 50;

export default function TreatmentsPage() {
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const loadData = useCallback(async (targetPage = page) => {
    setError('');
    setLoading(true);
    try {
      const [allAnimals, treatmentsRes] = await Promise.all([
        loadAllAnimals(), api.get<RecordPage<Treatment>>('/treatments/', { params: { page: targetPage, per_page: PAGE_SIZE } }),
      ]);
      setAnimals(allAnimals);
      setTreatments(treatmentsRes.data.records);
      setTotal(treatmentsRes.data.total);
    } catch (err) { console.error(err); setError('Could not load treatments.'); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { void loadData(); }, [loadData]);

  return (
    <div className="page-shell">
      <div className="page-toolbar">
        <div className="page-header">
          <h1 className="page-title">Treatments</h1>
        </div>
        <button className="btn btn-primary page-toolbar-action" onClick={() => setShowModal(true)} id="add-treatment-btn">
          <Plus size={18} /> Log Treatment
        </button>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      {loading ? (
        <PageSkeleton />
      ) : error ? null : (
        <div className="glass-card table-wrapper min-w-0">
          <table className="data-table">
            <thead>
              <tr><th>Date</th><th>Animal</th><th>Type</th><th>Medication</th><th>Dosage</th><th>By</th><th>Next Date</th></tr>
            </thead>
            <tbody>
              {treatments.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8" style={{ color: 'var(--muted)' }}>No treatments found</td></tr>
              ) : treatments.map((t) => (
                <tr key={t.id}>
                  <td data-label="Date" className="whitespace-nowrap">{t.treatment_date}</td>
                  <td data-label="Animal" className="font-mono text-sm" style={{ color: 'var(--emerald)' }}>{t.animal_uid}</td>
                  <td data-label="Type" className="capitalize">{t.treatment_type}</td>
                  <td data-label="Medication">{t.medication || '—'}</td>
                  <td data-label="Dosage">{t.dosage || '—'}</td>
                  <td data-label="By">{t.administered_by || '—'}</td>
                  <td data-label="Next date">{t.next_treatment_date || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && <RecordPagination page={page} total={total} perPage={PAGE_SIZE} onChange={setPage} />}

      {showModal && (
        <AddTreatmentModal animals={animals} onClose={() => setShowModal(false)} onCreated={() => { setShowModal(false); if (page === 1) void loadData(1); else setPage(1); }} />
      )}
    </div>
  );
}

function AddTreatmentModal({ animals, onClose, onCreated }: { animals: Animal[]; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    animal_id: '', treatment_type: 'medication', medication: '', dosage: '',
    treatment_date: '', next_treatment_date: '', administered_by: '', notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/treatments/', {
        ...form, animal_id: parseInt(form.animal_id),
        next_treatment_date: form.next_treatment_date || null,
      });
      onCreated();
    } catch (err) { console.error(err); setError('Could not save treatment.'); }
    finally { setSubmitting(false); }
  }

  return (
    <Dialog label="Add Treatment" onClose={onClose}>
        <div className="modal-header">
          <h2 className="text-lg font-semibold text-white/90">Log Treatment</h2>
          <button onClick={onClose} className="btn btn-ghost btn-sm" aria-label="Close dialog">✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            {error && <div className="form-error" role="alert">{error}</div>}
            <div><label className="input-label">Animal *</label>
              <select className="input-field" value={form.animal_id} onChange={(e) => setForm({ ...form, animal_id: e.target.value })} required>
                <option value="">Select animal...</option>
                {animals.map((a) => <option key={a.id} value={a.id}>{a.animal_uid} — {a.name || a.species}</option>)}
              </select></div>
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-4 sm:gap-5">
              <div><label className="input-label">Treatment Type *</label>
                <select className="input-field" value={form.treatment_type} onChange={(e) => setForm({ ...form, treatment_type: e.target.value })}>
                  <option value="medication">Medication</option><option value="surgery">Surgery</option>
                  <option value="therapy">Therapy</option><option value="other">Other</option>
                </select></div>
              <div><label className="input-label">Date *</label>
                <input className="input-field" type="date" value={form.treatment_date} onChange={(e) => setForm({ ...form, treatment_date: e.target.value })} required /></div>
            </div>
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-4 sm:gap-5">
              <div><label className="input-label">Medication</label>
                <input className="input-field" value={form.medication} onChange={(e) => setForm({ ...form, medication: e.target.value })} /></div>
              <div><label className="input-label">Dosage</label>
                <input className="input-field" value={form.dosage} onChange={(e) => setForm({ ...form, dosage: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-4 sm:gap-5">
              <div><label className="input-label">Administered By</label>
                <input className="input-field" value={form.administered_by} onChange={(e) => setForm({ ...form, administered_by: e.target.value })} /></div>
              <div><label className="input-label">Next Treatment Date</label>
                <input className="input-field" type="date" value={form.next_treatment_date} onChange={(e) => setForm({ ...form, next_treatment_date: e.target.value })} /></div>
            </div>
            <div><label className="input-label">Notes</label>
              <textarea className="input-field" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? <div className="spinner w-4 h-4 border-2" /> : 'Save Treatment'}</button>
          </div>
        </form>
    </Dialog>
  );
}
