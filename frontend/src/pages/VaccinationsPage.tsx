import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import api from '@/lib/api';
import { loadAllAnimals } from '@/lib/animals';
import type { Vaccination, Animal, RecordPage } from '@/types';
import PageSkeleton from '@/components/ui/PageSkeleton';
import Dialog from '@/components/ui/Dialog';
import RecordPagination from '@/components/ui/RecordPagination';

const PAGE_SIZE = 50;

export default function VaccinationsPage() {
  const [vaccinations, setVaccinations] = useState<Vaccination[]>([]);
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
      const [allAnimals, vaccinationsRes] = await Promise.all([
        loadAllAnimals(), api.get<RecordPage<Vaccination>>('/vaccinations/', { params: { page: targetPage, per_page: PAGE_SIZE } }),
      ]);
      setAnimals(allAnimals);
      setVaccinations(vaccinationsRes.data.records);
      setTotal(vaccinationsRes.data.total);
    } catch (err) { console.error(err); setError('Could not load vaccinations.'); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { void loadData(); }, [loadData]);

  return (
    <div className="page-shell">
      <div className="page-toolbar">
        <div className="page-header">
          <h1 className="page-title">Vaccinations</h1>
        </div>
        <button className="btn btn-primary page-toolbar-action" onClick={() => setShowModal(true)} id="add-vaccination-btn">
          <Plus size={18} /> Log Vaccination
        </button>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      {loading ? (
        <PageSkeleton />
      ) : error ? null : (
        <div className="glass-card table-wrapper min-w-0">
          <table className="data-table">
            <thead>
              <tr><th>Date</th><th>Animal</th><th>Vaccine</th><th>Batch #</th><th>By</th><th>Next Due</th></tr>
            </thead>
            <tbody>
              {vaccinations.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-8" style={{ color: 'var(--muted)' }}>No vaccinations found</td></tr>
              ) : vaccinations.map((v) => (
                <tr key={v.id}>
                  <td data-label="Date" className="whitespace-nowrap">{v.vaccination_date}</td>
                  <td data-label="Animal" className="font-mono text-sm" style={{ color: 'var(--emerald)' }}>{v.animal_uid}</td>
                  <td data-label="Vaccine">{v.vaccine_name}</td>
                  <td data-label="Batch #" className="font-mono text-sm">{v.batch_number || '—'}</td>
                  <td data-label="By">{v.administered_by || '—'}</td>
                  <td data-label="Next due">{v.next_due_date ? <span className="badge badge-warning">{v.next_due_date}</span> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && <RecordPagination page={page} total={total} perPage={PAGE_SIZE} onChange={setPage} />}

      {showModal && (
        <AddVaccinationModal animals={animals} onClose={() => setShowModal(false)} onCreated={() => { setShowModal(false); if (page === 1) void loadData(1); else setPage(1); }} />
      )}
    </div>
  );
}

function AddVaccinationModal({ animals, onClose, onCreated }: { animals: Animal[]; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    animal_id: '', vaccine_name: '', batch_number: '', vaccination_date: '',
    next_due_date: '', administered_by: '', notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/vaccinations/', {
        ...form, animal_id: parseInt(form.animal_id),
        next_due_date: form.next_due_date || null,
      });
      onCreated();
    } catch (err) { console.error(err); setError('Could not save vaccination.'); }
    finally { setSubmitting(false); }
  }

  return (
    <Dialog label="Add Vaccination" onClose={onClose}>
        <div className="modal-header">
          <h2 className="text-lg font-semibold text-white/90">Log Vaccination</h2>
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
              <div><label className="input-label">Vaccine Name *</label>
                <input className="input-field" value={form.vaccine_name} onChange={(e) => setForm({ ...form, vaccine_name: e.target.value })} required /></div>
              <div><label className="input-label">Batch Number</label>
                <input className="input-field" value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-4 sm:gap-5">
              <div><label className="input-label">Date *</label>
                <input className="input-field" type="date" value={form.vaccination_date} onChange={(e) => setForm({ ...form, vaccination_date: e.target.value })} required /></div>
              <div><label className="input-label">Next Due Date</label>
                <input className="input-field" type="date" value={form.next_due_date} onChange={(e) => setForm({ ...form, next_due_date: e.target.value })} /></div>
            </div>
            <div><label className="input-label">Administered By</label>
              <input className="input-field" value={form.administered_by} onChange={(e) => setForm({ ...form, administered_by: e.target.value })} /></div>
            <div><label className="input-label">Notes</label>
              <textarea className="input-field" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? <div className="spinner w-4 h-4 border-2" /> : 'Save Vaccination'}</button>
          </div>
        </form>
    </Dialog>
  );
}
