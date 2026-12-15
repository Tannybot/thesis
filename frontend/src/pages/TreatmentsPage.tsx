import type { Treatment } from '@/types';
import RecordListPage from '@/components/records/RecordListPage';
import RecordRow from '@/components/records/RecordRow';

export default function TreatmentsPage() {
  return (
    <RecordListPage title="Treatments" kind="treatments" addLabel="Log Treatment" buttonId="add-treatment-btn">
      {(records, open) => <TreatmentsTable records={records} onOpen={open} showAnimal />}
    </RecordListPage>
  );
}

export function TreatmentsTable({ records, onOpen, showAnimal }: {
  records: Treatment[];
  onOpen: (record: Treatment) => void;
  showAnimal?: boolean;
}) {
  return (
    <div className="glass-card table-wrapper min-w-0">
      <table className="data-table">
        <thead>
          <tr><th>Date</th>{showAnimal && <th>Animal</th>}<th>Type</th><th>Medication</th><th>Dosage</th><th>Administered By</th><th>Next Date</th></tr>
        </thead>
        <tbody>
          {records.length === 0 ? (
            <tr><td colSpan={showAnimal ? 7 : 6} className="text-center py-8" style={{ color: 'var(--muted)' }}>No treatments found</td></tr>
          ) : records.map((t) => (
            <RecordRow key={t.id} record={t} date={t.treatment_date} showAnimal={showAnimal} onOpen={() => onOpen(t)}>
              <td data-label="Type" className="capitalize">{t.treatment_type}</td>
              <td data-label="Medication">{t.medication || '—'}</td>
              <td data-label="Dosage">{t.dosage || '—'}</td>
              <td data-label="Administered by">{t.administered_by || '—'}</td>
              <td data-label="Next date">{t.next_treatment_date || '—'}</td>
            </RecordRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}
