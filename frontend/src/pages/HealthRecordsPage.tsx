import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import api from '@/lib/api';
import { loadAllAnimals } from '@/lib/animals';
import type { HealthRecord, Animal, RecordPage } from '@/types';
import CollapsibleText from '@/components/ui/CollapsibleText';
import PageSkeleton from '@/components/ui/PageSkeleton';
import Dialog from '@/components/ui/Dialog';
import RecordPagination from '@/components/ui/RecordPagination';

const PAGE_SIZE = 50;

export default function HealthRecordsPage() {
  const [records, setRecords] = useState<HealthRecord[]>([]);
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
      const [allAnimals, recordsRes] = await Promise.all([
        loadAllAnimals(), api.get<RecordPage<HealthRecord>>('/health-records/', { params: { page: targetPage, per_page: PAGE_SIZE } }),
      ]);
      setAnimals(allAnimals);
      setRecords(recordsRes.data.records);
      setTotal(recordsRes.data.total);
    } catch (err) { console.error(err); setError('Could not load health records.'); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { void loadData(); }, [loadData]);

  return (
    <div className="page-shell">
      <div className="page-toolbar">
        <div className="page-header">
          <h1 className="page-title">Health Records</h1>
        </div>
        <button className="btn btn-primary page-toolbar-action" onClick={() => setShowModal(true)} id="add-health-record-btn">
          <Plus size={18} /> Add Record
        </button>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      {loading ? (
        <PageSkeleton />
      ) : error ? null : (
        <div className="glass-card table-wrapper min-w-0">
          <table className="data-table">
            <thead>
              <tr><th>Date</th><th>Animal</th><th>Type</th><th>Description</th><th>Severity</th><th>Diagnosis</th><th>Recorded By</th></tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8" style={{ color: 'var(--muted)' }}>No health records found</td></tr>
              ) : records.map((r) => (
                <tr key={r.id}>
                  <td data-label="Date" className="whitespace-nowrap">{r.record_date}</td>
                  <td data-label="Animal" className="font-mono text-sm" style={{ color: 'var(--emerald)' }}>{r.animal_uid}</td>
                  <td data-label="Type" className="capitalize">{r.record_type}</td>
                  <td data-label="Description" className="max-w-[320px]"><CollapsibleText text={r.description} collapsedLength={88} /></td>
                  <td data-label="Severity">{r.severity && <span className={`badge badge-${r.severity}`}>{r.severity}</span>}</td>
                  <td data-label="Diagnosis">{r.diagnosis || '—'}</td>
                  <td data-label="Recorded by">{r.recorder_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && <RecordPagination page={page} total={total} perPage={PAGE_SIZE} onChange={setPage} />}

      {showModal && (
        <AddHealthRecordModal
          animals={animals}
          onClose={() => setShowModal(false)}
          onCreated={() => { setShowModal(false); if (page === 1) void loadData(1); else setPage(1); }}
        />
      )}
    </div>
  );
}

function AddHealthRecordModal({ animals, onClose, onCreated }: { animals: Animal[]; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ animal_id: '', record_type: 'checkup', description: '', severity: 'low', diagnosis: '', record_date: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/health-records/', { ...form, animal_id: parseInt(form.animal_id) });
      onCreated();
    } catch (err) { console.error(err); setError('Could not save health record.'); }
    finally { setSubmitting(false); }
  }

  return (
    <Dialog label="Add Health Record" onClose={onClose}>
        <div className="modal-header">
          <h2 className="text-lg font-semibold text-white/90">Add Health Record</h2>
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
              <div><label className="input-label">Record Type *</label>
                <select className="input-field" value={form.record_type} onChange={(e) => setForm({ ...form, record_type: e.target.value })}>
                  <option value="checkup">Checkup</option><option value="disease">Disease</option>
                  <option value="mortality">Mortality</option><option value="observation">Observation</option>
                </select></div>
              <div><label className="input-label">Severity</label>
                <select className="input-field" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                  <option value="low">Low</option><option value="medium">Medium</option>
                  <option value="high">High</option><option value="critical">Critical</option>
                </select></div>
            </div>
            <div><label className="input-label">Date *</label>
              <input className="input-field" type="date" value={form.record_date} onChange={(e) => setForm({ ...form, record_date: e.target.value })} required /></div>
            <div><label className="input-label">Description *</label>
              <textarea className="input-field" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required /></div>
            <div><label className="input-label">Diagnosis</label>
              <input className="input-field" value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} /></div>
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <div className="spinner w-4 h-4 border-2" /> : 'Save Record'}
            </button>
          </div>
        </form>
    </Dialog>
  );
}
