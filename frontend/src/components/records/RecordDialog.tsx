import { useEffect, useState } from 'react';
import axios from 'axios';
import { Pencil, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import Dialog from '@/components/ui/Dialog';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import { loadAllAnimals } from '@/lib/animals';
import type { Animal } from '@/types';
import { definitions, initialValues, kindOf, timestamp, type AnimalRecord, type Field, type RecordKind } from './fields';

type Props = {
  onClose: () => void;
  onChanged: () => void;
} & (
  | { record: AnimalRecord }
  | { kind: RecordKind }
);

function FieldInput({ field, value, onChange }: {
  field: Field;
  value: string;
  onChange: (value: string) => void;
}) {
  const input = {
    id: `record-${field.name}`,
    name: field.name,
    className: 'input-field',
    value,
    required: field.required,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
  };
  return (
    <div className={field.wide ? 'col-span-full' : ''}>
      <label className="input-label" htmlFor={input.id}>{field.label}{field.required && ' *'}</label>
      {field.options ? (
        <select {...input}>
          {!field.required && <option value="">None</option>}
          {value && !field.options.includes(value) && <option value={value}>{value}</option>}
          {field.options.map(option => (
            <option key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</option>
          ))}
        </select>
      ) : field.type === 'textarea' ? (
        <textarea {...input} rows={3} maxLength={field.maxLength} />
      ) : (
        <input {...input} type={field.type ?? 'text'} maxLength={field.maxLength} />
      )}
    </div>
  );
}

function Detail({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-full' : ''}>
      <dt className="animal-identity-label">{label}</dt>
      <dd className="mt-1 text-sm whitespace-pre-wrap">{value || '—'}</dd>
    </div>
  );
}

export default function RecordDialog(props: Props) {
  const { user, isAdmin } = useAuth();
  const record = 'record' in props ? props.record : undefined;
  const kind = 'record' in props ? kindOf(props.record) : props.kind;
  const { title, create, fields } = definitions[kind];
  const canManage = isAdmin || (!!user && record?.recorded_by === user.id);
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>(record ? 'view' : 'edit');
  const [original] = useState(() => initialValues(fields, record));
  const [values, setValues] = useState(original);
  const [animalId, setAnimalId] = useState('');
  const [animals, setAnimals] = useState<Animal[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const deleting = mode === 'delete';
  const heading = !record ? create : mode === 'view' ? title + ' Details' : (deleting ? 'Delete ' : 'Edit ') + title;
  const visibleFields = fields.filter(field =>
    field.name !== 'buyer_info' || values.movement_type === 'sale' || (original.movement_type !== 'sale' && original.buyer_info)
  );

  useEffect(() => {
    if (record) return;
    let active = true;
    loadAllAnimals()
      .then(items => { if (active) setAnimals(items); })
      .catch(() => {
        if (!active) return;
        setAnimals([]);
        setError('Could not load animals. Reopen this form to try again.');
      });
    return () => { active = false; };
  }, [record]);

  function close() {
    if (busy) return;
    if (!record || mode === 'view') return props.onClose();
    setMode('view');
    setValues(original);
    setError('');
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || mode === 'view' || (record && !canManage)) return;
    setError('');
    setBusy(true);
    try {
      if (deleting && record) {
        await api.delete(`/${kind}/${record.id}`);
      } else {
        const changes: Record<string, string | null> = {};
        for (const field of visibleFields) {
          const value = values[field.name].trim();
          if (field.required && !value) {
            setError(`${field.label} is required.`);
            return;
          }
          if (record && value === original[field.name]) continue;
          changes[field.name] = field.type === 'datetime-local' && value ? new Date(value).toISOString() : value || null;
        }
        if (original.movement_type === 'sale' && values.movement_type !== 'sale') changes.buyer_info = null;
        if (record) await api.put(`/${kind}/${record.id}`, changes);
        else await api.post(`/${kind}/`, { ...changes, animal_id: Number(animalId) });
      }
      props.onChanged();
    } catch (err) {
      const detail = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      setError(typeof detail === 'string' ? detail : `Could not ${deleting ? 'delete' : 'save'} this ${title.toLowerCase()}. Try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog label={heading} onClose={close}>
      <div className="modal-header">
        <div>
          <h2 className="text-lg font-semibold">{heading}</h2>
          {record && <p className="text-sm">#{record.id} · {record.animal_uid}</p>}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Close dialog" onClick={props.onClose} disabled={busy}>
          <X size={18} />
        </button>
      </div>
      {record && mode === 'view' ? (
        <>
          <div className="modal-body">
            <dl className="grid grid-cols-1 min-[480px]:grid-cols-2">
              {visibleFields.map(field => {
                const value = original[field.name];
                return <Detail key={field.name} label={field.label} wide={field.wide}
                  value={field.type === 'datetime-local' && value ? new Date(value).toLocaleString() : value} />;
              })}
              {'health_record_id' in record && record.health_record_id &&
                <Detail label="Health record" value={`#${record.health_record_id}`} />}
              <Detail label="Recorded by" value={record.recorder_name} />
              <Detail label="Recorded on" value={timestamp(record.created_at).toLocaleString()} />
            </dl>
            {!canManage && <p className="text-sm" style={{ color: 'var(--muted)' }}>Only the creator or an administrator can edit or delete this record.</p>}
          </div>
          <div className="modal-footer">
            <Link className="btn btn-secondary mr-auto" to={`/animals/${record.animal_id}`} onClick={props.onClose}>Animal profile</Link>
            {canManage && (
              <>
                <button type="button" className="btn btn-danger" onClick={() => setMode('delete')}>
                  <Trash2 size={16} /> Delete
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setMode('edit')}>
                  <Pencil size={16} /> Edit
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <form onSubmit={submit} aria-busy={busy}>
          <div className="modal-body">
            {deleting ? (
              <p role="alert">
                Permanently delete this {title.toLowerCase()} for {record?.animal_uid}?
                {kind === 'health-records' && ' Linked treatments will be kept without this link.'}
                {' '}This cannot be undone.
              </p>
            ) : (
              <fieldset className="grid grid-cols-1 min-[480px]:grid-cols-2" disabled={busy}>
                {!record && (
                  <div className="col-span-full">
                    <label className="input-label" htmlFor="record-animal">Animal *</label>
                    <select id="record-animal" className="input-field" value={animalId} required disabled={!animals?.length} onChange={event => setAnimalId(event.target.value)}>
                      <option value="">{!animals ? 'Loading animals…' : animals.length ? 'Select animal...' : 'No animals available'}</option>
                      {animals?.map(animal => (
                        <option key={animal.id} value={animal.id}>{animal.animal_uid} — {animal.name || animal.species}</option>
                      ))}
                    </select>
                  </div>
                )}
                {visibleFields.map(field => (
                  <FieldInput key={field.name} field={field} value={values[field.name]}
                    onChange={value => setValues({ ...values, [field.name]: value })} />
                ))}
              </fieldset>
            )}
            {error && <div className="form-error" role="alert">{error}</div>}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>Cancel</button>
            <button type="submit" className={deleting ? 'btn btn-danger' : 'btn btn-primary'} disabled={busy || (!record && !animals?.length)}>
              {deleting ? (busy ? 'Deleting…' : 'Delete ' + title) : busy ? 'Saving…' : record ? 'Save Changes' : 'Save ' + title}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
