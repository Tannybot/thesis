import type { Vaccination } from '@/types';
import RecordListPage from '@/components/records/RecordListPage';
import RecordRow from '@/components/records/RecordRow';

export default function VaccinationsPage() {
  return (
    <RecordListPage title="Vaccinations" kind="vaccinations" addLabel="Log Vaccination" buttonId="add-vaccination-btn">
      {(records, open) => <VaccinationsTable records={records} onOpen={open} showAnimal />}
    </RecordListPage>
  );
}

export function VaccinationsTable({ records, onOpen, showAnimal }: {
  records: Vaccination[];
  onOpen: (record: Vaccination) => void;
  showAnimal?: boolean;
}) {
  return (
    <div className="glass-card table-wrapper min-w-0">
      <table className="data-table">
        <thead>
          <tr><th>Date</th>{showAnimal && <th>Animal</th>}<th>Vaccine</th><th>Batch #</th><th>Administered By</th><th>Next Due</th></tr>
        </thead>
        <tbody>
          {records.length === 0 ? (
            <tr><td colSpan={showAnimal ? 6 : 5} className="text-center py-8" style={{ color: 'var(--muted)' }}>No vaccinations found</td></tr>
          ) : records.map((v) => (
            <RecordRow key={v.id} record={v} date={v.vaccination_date} showAnimal={showAnimal} onOpen={() => onOpen(v)}>
              <td data-label="Vaccine">{v.vaccine_name}</td>
              <td data-label="Batch #" className="font-mono text-sm">{v.batch_number || '—'}</td>
              <td data-label="Administered by">{v.administered_by || '—'}</td>
              <td data-label="Next due">{v.next_due_date ? <span className="badge badge-warning">{v.next_due_date}</span> : '—'}</td>
            </RecordRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}
