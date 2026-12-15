import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { Beef, Filter, Pencil, Plus, QrCode, Search, Sprout, Trash2, TrendingUp, Weight, X } from 'lucide-react';
import api from '@/lib/api';
import type { Animal, PaginatedResponse } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import PageSkeleton from '@/components/ui/PageSkeleton';
import PageHeader from '@/components/ui/PageHeader';
import Dialog from '@/components/ui/Dialog';

const breedsBySpecies: Record<string, string[]> = {
  cattle: ['Angus', 'Brahman', 'Charolais', 'Hereford', 'Holstein', 'Jersey', 'Limousin', 'Simmental'],
  goat: ['Alpine', 'Anglo-Nubian', 'Boer', 'LaMancha', 'Philippine Native', 'Saanen', 'Toggenburg'],
  sheep: ['Dorper', 'Hampshire', 'Katahdin', 'Merino', 'Rambouillet', 'Suffolk'],
  pig: ['Berkshire', 'Duroc', 'Hampshire', 'Landrace', 'Large White', 'Philippine Native', 'Pietrain'],
  poultry: ['Australorp', 'Brahma', 'Leghorn', 'Orpington', 'Pekin Duck', 'Plymouth Rock', 'Rhode Island Red', 'Silkie'],
  dog: [
    'Beagle', 'Chihuahua', 'Dachshund', 'French Bulldog', 'German Shepherd', 'Golden Retriever',
    'Labrador Retriever', 'Pomeranian', 'Poodle', 'Pug', 'Shih Tzu', 'Siberian Husky',
  ],
};

const speciesOptions = Object.keys(breedsBySpecies).map((species) => (
  <option key={species} value={species}>{species.charAt(0).toUpperCase() + species.slice(1)}</option>
));
const statusOptions = ['', 'active', 'sold', 'deceased', 'transferred'];

function animalTitle(animal: Animal) {
  return animal.name || animal.animal_uid.split('-')[1] || animal.animal_uid;
}

function requestError(err: unknown, fallback: string): string {
  if (!axios.isAxiosError<{ detail?: unknown }>(err)) return fallback;
  const detail = err.response?.data?.detail;
  return typeof detail === 'string' && detail.trim() ? detail : fallback;
}

function isAnimalPage(value: unknown): value is PaginatedResponse<Animal> {
  if (!value || typeof value !== 'object') return false;
  const page = value as Record<string, unknown>;
  return typeof page.total === 'number'
    && Number.isFinite(page.total)
    && Array.isArray(page.animals)
    && page.animals.every((animal: unknown) => {
      if (!animal || typeof animal !== 'object') return false;
      const item = animal as Record<string, unknown>;
      return typeof item.id === 'number'
        && typeof item.animal_uid === 'string'
        && typeof item.species === 'string'
        && typeof item.gender === 'string'
        && typeof item.status === 'string'
        && (item.name == null || typeof item.name === 'string')
        && (item.breed == null || typeof item.breed === 'string')
        && (item.weight == null || typeof item.weight === 'number')
        && (item.growth_stage == null || typeof item.growth_stage === 'string');
    });
}

export type AnimalAction = { kind: 'edit' | 'delete'; animal: Animal };

export default function AnimalsPage() {
  const { isAdmin } = useAuth();
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [species, setSpecies] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [action, setAction] = useState<AnimalAction | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const loadAnimals = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: { page: number; per_page: number; search?: string; species?: string; status?: string } = { page, per_page: 20 };
      if (appliedSearch) params.search = appliedSearch;
      if (species) params.species = species;
      if (statusFilter) params.status = statusFilter;
      const res = await api.get<unknown>('/animals/', { params });
      if (!isAnimalPage(res.data)) {
        console.error('Animals API returned an unexpected response shape');
        setAnimals([]);
        setTotal(0);
        setError('Animals could not be displayed because the server returned an unexpected response. Please try again later.');
        return;
      }
      const lastPage = Math.max(1, Math.ceil(res.data.total / 20));
      if (page > lastPage) setPage(lastPage);
      setAnimals(res.data.animals);
      setTotal(res.data.total);
    } catch (err) {
      setError(requestError(err, 'Failed to load animals.'));
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, species, statusFilter]);

  useEffect(() => {
    void loadAnimals();
  }, [loadAnimals]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(search.trim());
  }

  function getStatusBadge(status: string) {
    const classes: Record<string, string> = {
      active: 'badge-active',
      sold: 'badge-sold',
      deceased: 'badge-deceased',
      transferred: 'badge-warning',
    };
    return `badge ${classes[status] || 'badge-active'}`;
  }

  const closeAction = useCallback(() => setAction(null), []);

  function handleSaved(updated: Animal) {
    closeAction();
    setNotice('Animal updated successfully.');
    setAnimals((current) => current.map((animal) => animal.id === updated.id ? updated : animal));
    if (appliedSearch) void loadAnimals();
  }

  function handleDeleted() {
    closeAction();
    setNotice('Animal deleted successfully.');
    if (animals.length === 1 && page > 1) setPage(page - 1);
    else void loadAnimals();
  }

  return (
    <div className="page-shell">
      <PageHeader title="Animals" subtitle={`${total} registered`}>
        {!isAdmin && (
          <button className="btn btn-primary page-toolbar-action" onClick={() => setShowCreateModal(true)} id="register-animal-btn">
            <Plus size={18} />
            Register Animal
          </button>
        )}
      </PageHeader>

      <div className="glass-card animal-filter-card">
        <form onSubmit={handleSearch} className="filter-bar">
          <div className="filter-bar-search">
            <Search size={16} />
            <input
              type="text"
              className="input-field"
              placeholder="Search by name, UID, or breed..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              id="animal-search"
            />
          </div>
          <div className="filter-bar-controls">
            <select
              className="input-field"
              value={species}
              onChange={(e) => { setSpecies(e.target.value); setPage(1); }}
              id="species-filter"
            >
              <option value="">All Species</option>
              {speciesOptions}
            </select>
            <select
              className="input-field"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              id="status-filter"
            >
              <option value="">All Status</option>
              {statusOptions.filter(Boolean).map((s) => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </select>
            <button type="submit" className="btn btn-secondary">
              <Filter size={16} /> Filter
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div
          className="p-4 rounded-xl text-sm font-semibold"
          role="alert"
          style={{
            background: 'rgba(251, 113, 133, 0.12)',
            border: '1px solid rgba(251, 113, 133, 0.25)',
            color: 'var(--rose)',
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="notice-toast" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={16} /></button>
        </div>
      )}

      {loading ? (
        <PageSkeleton variant="cards" />
      ) : error ? null : animals.length === 0 ? (
        <div className="empty-state glass-card">
          <QrCode size={46} style={{ color: 'var(--emerald)' }} />
          <p className="text-lg font-bold text-white">No animals found</p>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            {isAdmin ? 'No user-submitted animals are available for monitoring.' : 'Register an animal to begin building its traceability record.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid-animals">
            {animals.map((animal) => (
              <div
                key={animal.id}
                className="glass-card glass-card-interactive animal-card"
                id={`animal-card-${animal.id}`}
              >
                <Link to={`/animals/${animal.id}`} className="animal-card-link"
                  aria-label={`View ${animalTitle(animal)} (${animal.animal_uid})`}>
                  <div className="animal-card-heading">
                    <div className="animal-icon">
                      <Beef size={28} />
                    </div>
                    <div className="animal-card-identity">
                      <h3 className="animal-card-title">{animalTitle(animal)}</h3>
                      <p className="animal-card-uid">#{animal.animal_uid}</p>
                      <p className="animal-card-species">{animal.species}</p>
                    </div>
                    <span className={getStatusBadge(animal.status)}>{animal.status}</span>
                  </div>

                  <div className="animal-meta-grid">
                    <div className="animal-meta">
                      <span className="animal-meta-icon"><Sprout size={16} /></span>
                      <span className="animal-meta-copy">
                        <span className="animal-meta-label">Breed</span>
                        <span className="animal-meta-value">{animal.breed || 'N/A'}</span>
                      </span>
                    </div>
                    <div className="animal-meta">
                      <span className="animal-meta-icon"><Weight size={16} /></span>
                      <span className="animal-meta-copy">
                        <span className="animal-meta-label">Weight</span>
                        <span className="animal-meta-value">{animal.weight != null ? `${animal.weight} kg` : 'N/A'}</span>
                      </span>
                    </div>
                    <div className="animal-meta">
                      <span className="animal-meta-icon"><TrendingUp size={16} /></span>
                      <span className="animal-meta-copy">
                        <span className="animal-meta-label">Stage / Gender</span>
                        <span className="animal-meta-value">{animal.growth_stage || 'N/A'} / {animal.gender}</span>
                      </span>
                    </div>
                  </div>
                </Link>

                <AnimalActionButtons animal={animal} onAction={next => { setNotice(''); setAction(next); }} />
              </div>
            ))}
          </div>

          {total > 20 && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button className="btn btn-secondary btn-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span className="text-sm font-bold" style={{ color: 'var(--muted)' }}>
                Page {page} of {Math.ceil(total / 20)}
              </span>
              <button className="btn btn-secondary btn-sm" disabled={page >= Math.ceil(total / 20)} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          )}
        </>
      )}

      {showCreateModal && (
        <CreateAnimalModal
          onClose={() => setShowCreateModal(false)}
          onCreated={() => { setShowCreateModal(false); loadAnimals(); }}
        />
      )}

      {action && (
        <AnimalActionDialog
          action={action}
          onClose={closeAction}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}

export function AnimalActionButtons({ animal, onAction }: {
  animal: Animal;
  onAction: (action: AnimalAction) => void;
}) {
  const { user, isAdmin } = useAuth();
  if (!isAdmin && (!user || user.id !== animal.registered_by || user.id !== animal.owner_id)) return null;
  return (
    <div className="animal-card-actions" role="group" aria-label={`Actions for ${animalTitle(animal)} (${animal.animal_uid})`}>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        aria-haspopup="dialog"
        onClick={() => onAction({ kind: 'edit', animal })}
      >
        <Pencil size={15} aria-hidden="true" />
        Edit
      </button>
      <button
        type="button"
        className="btn btn-danger btn-sm"
        aria-haspopup="dialog"
        onClick={() => onAction({ kind: 'delete', animal })}
      >
        <Trash2 size={15} aria-hidden="true" />
        Delete
      </button>
    </div>
  );
}

export function AnimalActionDialog({
  action: { animal, kind },
  onClose,
  onSaved,
  onDeleted,
}: {
  action: AnimalAction;
  onClose: () => void;
  onSaved: (animal: Animal) => void;
  onDeleted: () => void;
}) {
  const deleting = kind === 'delete';
  const title = deleting ? 'Delete Animal' : 'Edit Animal';
  const initial = {
    name: animal.name ?? '', breed: animal.breed ?? '', gender: animal.gender,
    weight: animal.weight?.toString() ?? '', date_of_birth: animal.date_of_birth ?? '',
    growth_stage: animal.growth_stage ?? '', notes: animal.notes ?? '',
  };
  const [form, setForm] = useState(initial);
  const changes = Object.fromEntries(
    (Object.keys(initial) as (keyof typeof initial)[])
      .filter(key => form[key].trim() !== initial[key])
      .map(key => [key, key === 'weight' && form[key] ? Number(form[key]) : form[key].trim() || null])
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    if (!submitting) onClose();
  }, [onClose, submitting]);

  useEffect(() => {
    if (deleting) cancel.current?.focus();
    else input.current?.select();
  }, [deleting]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (!deleting && typeof changes.name === 'string' && changes.name.length < 2) {
      setError('Enter a name with at least 2 characters.');
      input.current?.focus();
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (deleting) {
        await api.delete(`/animals/${animal.id}`);
        onDeleted();
      } else {
        const response = await api.put<Animal>(`/animals/${animal.id}`, changes);
        onSaved(response.data);
      }
    } catch (err) {
      setError(requestError(err, deleting ? 'Could not delete this animal.' : 'Could not save changes.'));
      setSubmitting(false);
    }
  }

  return (
    <Dialog label={title} onClose={close}>
      <div className="modal-header">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={close} disabled={submitting} className="btn btn-ghost btn-sm" aria-label="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <form onSubmit={handleSubmit} aria-busy={submitting}>
        <div className="modal-body space-y-4">
          <div className="animal-action-identity">
            <span className="animal-icon"><Beef size={24} aria-hidden="true" /></span>
            <div>
              <strong>{animalTitle(animal)}</strong>
              <p className="animal-card-uid">#{animal.animal_uid}</p>
            </div>
          </div>
          {deleting ? (
            <p className="text-sm">
              This permanently deletes the animal, its photos, its QR code, and all linked health, treatment,
              vaccination, and movement records. This cannot be undone.
            </p>
          ) : (
            <fieldset className="grid grid-cols-1 min-[480px]:grid-cols-2" disabled={submitting}>
              <div>
                <label className="input-label" htmlFor="edit-animal-name">Animal Name</label>
                <input ref={input} id="edit-animal-name" className="input-field" value={form.name}
                  onChange={event => { setForm({ ...form, name: event.target.value }); setError(''); }} maxLength={100} />
              </div>
              <div>
                <label className="input-label" htmlFor="edit-animal-breed">Breed</label>
                <input id="edit-animal-breed" className="input-field" value={form.breed} maxLength={100}
                  onChange={event => setForm({ ...form, breed: event.target.value })} />
              </div>
              <div>
                <label className="input-label" htmlFor="edit-animal-gender">Gender *</label>
                <select id="edit-animal-gender" className="input-field" value={form.gender} required
                  onChange={event => setForm({ ...form, gender: event.target.value })}>
                  <option value="male">Male</option><option value="female">Female</option>
                </select>
              </div>
              <div>
                <label className="input-label" htmlFor="edit-animal-weight">Weight (kg)</label>
                <input id="edit-animal-weight" className="input-field" type="number" min="0" step="any" value={form.weight}
                  onChange={event => setForm({ ...form, weight: event.target.value })} />
              </div>
              <div>
                <label className="input-label" htmlFor="edit-animal-stage">Growth Stage</label>
                <input id="edit-animal-stage" className="input-field" value={form.growth_stage} maxLength={50}
                  onChange={event => setForm({ ...form, growth_stage: event.target.value })} />
              </div>
              <div>
                <label className="input-label" htmlFor="edit-animal-birth">Date of Birth</label>
                <input id="edit-animal-birth" className="input-field" type="date" value={form.date_of_birth}
                  onChange={event => setForm({ ...form, date_of_birth: event.target.value })} />
              </div>
              <div className="col-span-full">
                <label className="input-label" htmlFor="edit-animal-notes">Notes</label>
                <textarea id="edit-animal-notes" className="input-field" rows={3} value={form.notes} maxLength={8000}
                  onChange={event => setForm({ ...form, notes: event.target.value })} />
              </div>
            </fieldset>
          )}
          {error && <div className="form-error" role="alert">{error}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" ref={cancel} onClick={close} className="btn btn-secondary" disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            className={deleting ? 'btn btn-danger' : 'btn btn-primary'}
            disabled={submitting || (!deleting && !Object.keys(changes).length)}
          >
            {submitting && <span className="spinner w-4 h-4 border-2" aria-hidden="true" />}
            {deleting ? (submitting ? 'Deleting...' : 'Delete Animal') : (submitting ? 'Saving...' : 'Save Changes')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function CreateAnimalModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [formData, setFormData] = useState({
    name: '', species: 'cattle', breed: '', gender: 'male',
    weight: '', growth_stage: 'weaner', date_of_birth: '', notes: '',
  });
  const [customBreed, setCustomBreed] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post('/animals/', {
        ...formData,
        breed: formData.breed === 'other' ? customBreed.trim() : formData.breed,
        weight: formData.weight ? parseFloat(formData.weight) : null,
        date_of_birth: formData.date_of_birth || null,
      });
      onCreated();
    } catch (err: unknown) {
      setError(requestError(err, 'Failed to create animal'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog label="Register New Animal" onClose={onClose}>
        <div className="modal-header">
          <h2 className="text-lg font-bold text-white">Register New Animal</h2>
          <button onClick={onClose} className="btn btn-ghost btn-sm" aria-label="Close">Close</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            {error && (
              <div className="p-3 rounded-xl text-sm" style={{ background: 'rgba(251, 113, 133, 0.12)', border: '1px solid rgba(251, 113, 133, 0.25)', color: 'var(--rose)' }}>
                {error}
              </div>
            )}
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-5">
              <div>
                <label className="input-label">Name</label>
                <input className="input-field" placeholder="e.g., Bessie" value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
              </div>
              <div>
                <label className="input-label" htmlFor="animal-species">Species *</label>
                <select id="animal-species" className="input-field" value={formData.species}
                  onChange={(e) => {
                    setFormData({ ...formData, species: e.target.value, breed: '' });
                    setCustomBreed('');
                  }} required>
                  {speciesOptions}
                </select>
              </div>
              <div>
                <label className="input-label" htmlFor="animal-breed">Breed</label>
                <select id="animal-breed" className="input-field" value={formData.breed}
                  onChange={(e) => setFormData({ ...formData, breed: e.target.value })}>
                  <option value="">Select a breed</option>
                  {breedsBySpecies[formData.species].map((breed) => (
                    <option key={breed} value={breed}>{breed}</option>
                  ))}
                  <option value="Mixed breed">Mixed breed</option>
                  <option value="other">Other (specify)</option>
                </select>
                {formData.breed === 'other' && (
                  <div className="mt-3">
                    <label className="input-label" htmlFor="animal-custom-breed">Breed name *</label>
                    <input id="animal-custom-breed" className="input-field" placeholder="Enter breed name"
                      value={customBreed} onChange={(e) => setCustomBreed(e.target.value)}
                      maxLength={100} pattern=".*\S.*" required />
                  </div>
                )}
              </div>
              <div>
                <label className="input-label">Gender *</label>
                <select className="input-field" value={formData.gender}
                  onChange={(e) => setFormData({ ...formData, gender: e.target.value })} required>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
              <div>
                <label className="input-label">Weight (kg)</label>
                <input className="input-field" type="number" step="0.1" placeholder="0.0" value={formData.weight}
                  onChange={(e) => setFormData({ ...formData, weight: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Growth Stage</label>
                <select className="input-field" value={formData.growth_stage}
                  onChange={(e) => setFormData({ ...formData, growth_stage: e.target.value })}>
                  <option value="weaner">Weaner</option>
                  <option value="grower">Grower</option>
                  <option value="finisher">Finisher</option>
                  <option value="breeder">Breeder</option>
                </select>
              </div>
              <div className="min-[480px]:col-span-2">
                <label className="input-label">Date of Birth</label>
                <input className="input-field" type="date" value={formData.date_of_birth}
                  onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="input-label">Notes</label>
              <textarea className="input-field" rows={3} placeholder="Additional notes..."
                value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <div className="spinner w-4 h-4 border-2" /> : 'Register Animal'}
            </button>
          </div>
        </form>
    </Dialog>
  );
}
