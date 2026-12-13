import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin, Plus, Truck, UserRound } from 'lucide-react';
import api from '@/lib/api';
import { loadAllAnimals } from '@/lib/animals';
import type { Movement, Animal, RecordPage } from '@/types';
import CollapsibleText from '@/components/ui/CollapsibleText';
import PageSkeleton from '@/components/ui/PageSkeleton';
import Dialog from '@/components/ui/Dialog';
import RecordPagination from '@/components/ui/RecordPagination';

const PAGE_SIZE = 50;

export default function SupplyChainPage() {
  const [movements, setMovements] = useState<Movement[]>([]);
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
      const [allAnimals, movementsRes] = await Promise.all([
        loadAllAnimals(), api.get<RecordPage<Movement>>('/movements/', { params: { page: targetPage, per_page: PAGE_SIZE } }),
      ]);
      setAnimals(allAnimals);
      setMovements(movementsRes.data.records);
      setTotal(movementsRes.data.total);
    } catch (err) { console.error(err); setError('Could not load movements.'); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { void loadData(); }, [loadData]);

  function getTypeBadge(type: string) {
    const colors: Record<string, string> = {
      transfer: 'badge-active', transport: 'badge-sold', sale: 'badge-warning', slaughter: 'badge-deceased',
    };
    return `badge ${colors[type] || 'badge-active'}`;
  }

  return (
    <div className="page-shell">
      <div className="page-toolbar">
        <div className="page-header">
          <h1 className="page-title">Supply Chain</h1>
        </div>
        <button className="btn btn-primary page-toolbar-action" onClick={() => setShowModal(true)} id="add-movement-btn">
          <Plus size={18} /> Log Movement
        </button>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      {loading ? (
        <PageSkeleton variant="cards" />
      ) : error ? null : movements.length === 0 ? (
        <div className="empty-state glass-card" style={{ padding: '60px 20px' }}>
          <Truck size={48} className="mb-4" style={{ color: 'var(--emerald)' }} />
          <p className="text-lg font-medium" style={{ color: 'var(--muted)' }}>No movements recorded</p>
        </div>
      ) : (
        <div className="movement-list">
          {movements.map((m) => (
            <div key={m.id} className="glass-card movement-card">
              <div className="movement-card-main">
                <div className="movement-card-header">
                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                    <span className={getTypeBadge(m.movement_type)}>{m.movement_type}</span>
                    <span className="movement-uid">{m.animal_uid}</span>
                  </div>
                  <div className="movement-date">
                    <CalendarDays size={15} />
                    <span>{new Date(m.departure_date).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="movement-route">
                  <div className="movement-location">
                    <MapPin size={16} />
                    <span>{m.from_location}</span>
                  </div>
                  <div className="movement-arrow">
                    <ArrowRight size={16} />
                  </div>
                  <div className="movement-location">
                    <MapPin size={16} />
                    <span>{m.to_location}</span>
                  </div>
                </div>

                <div className="movement-meta">
                  {m.handler && <span><UserRound size={14} /> Handler: {m.handler}</span>}
                  {m.transport_method && <span className="capitalize"><Truck size={14} /> Via: {m.transport_method}</span>}
                  {m.purpose && <span>Purpose: <CollapsibleText text={m.purpose} collapsedLength={90} /></span>}
                </div>

                {m.buyer_info && (
                  <div className="movement-buyer">
                    <p>Buyer</p>
                    <span><CollapsibleText text={m.buyer_info} collapsedLength={120} /></span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && <RecordPagination page={page} total={total} perPage={PAGE_SIZE} onChange={setPage} />}

      {showModal && (
        <AddMovementModal animals={animals} onClose={() => setShowModal(false)} onCreated={() => { setShowModal(false); if (page === 1) void loadData(1); else setPage(1); }} />
      )}
    </div>
  );
}

function AddMovementModal({ animals, onClose, onCreated }: { animals: Animal[]; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    animal_id: '', movement_type: 'transport', from_location: '', to_location: '',
    departure_date: '', handler: '', transport_method: 'truck', purpose: '', buyer_info: '', notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/movements/', {
        ...form, animal_id: parseInt(form.animal_id),
        departure_date: new Date(form.departure_date).toISOString(),
        buyer_info: form.buyer_info || null,
      });
      onCreated();
    } catch (err) { console.error(err); setError('Could not save movement.'); }
    finally { setSubmitting(false); }
  }

  return (
    <Dialog label="Log Movement" onClose={onClose}>
        <div className="modal-header">
          <h2 className="text-lg font-semibold text-white/90">Log Movement</h2>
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
            <div className="form-grid">
              <div><label className="input-label">Movement Type *</label>
                <select className="input-field" value={form.movement_type} onChange={(e) => setForm({ ...form, movement_type: e.target.value })}>
                  <option value="transport">Transport</option><option value="transfer">Transfer</option>
                  <option value="sale">Sale</option><option value="slaughter">Slaughter</option>
                </select></div>
              <div><label className="input-label">Departure Date *</label>
                <input className="input-field" type="datetime-local" value={form.departure_date} onChange={(e) => setForm({ ...form, departure_date: e.target.value })} required /></div>
            </div>
            <div className="form-grid">
              <div><label className="input-label">From Location *</label>
                <input className="input-field" value={form.from_location} onChange={(e) => setForm({ ...form, from_location: e.target.value })} required /></div>
              <div><label className="input-label">To Location *</label>
                <input className="input-field" value={form.to_location} onChange={(e) => setForm({ ...form, to_location: e.target.value })} required /></div>
            </div>
            <div className="form-grid">
              <div><label className="input-label">Handler</label>
                <input className="input-field" value={form.handler} onChange={(e) => setForm({ ...form, handler: e.target.value })} /></div>
              <div><label className="input-label">Transport Method</label>
                <select className="input-field" value={form.transport_method} onChange={(e) => setForm({ ...form, transport_method: e.target.value })}>
                  <option value="truck">Truck</option><option value="rail">Rail</option>
                  <option value="walk">Walk</option><option value="other">Other</option>
                </select></div>
            </div>
            <div><label className="input-label">Purpose</label>
              <input className="input-field" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} /></div>
            {form.movement_type === 'sale' && (
              <div><label className="input-label">Buyer Information</label>
                <input className="input-field" value={form.buyer_info} onChange={(e) => setForm({ ...form, buyer_info: e.target.value })} /></div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? <div className="spinner w-4 h-4 border-2" /> : 'Log Movement'}</button>
          </div>
        </form>
    </Dialog>
  );
}
