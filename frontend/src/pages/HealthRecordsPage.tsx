import type { HealthRecord } from '@/types';
import CollapsibleText from '@/components/ui/CollapsibleText';
import RecordListPage from '@/components/records/RecordListPage';
import RecordRow from '@/components/records/RecordRow';

export default function HealthRecordsPage() {
  return (
    <RecordListPage title="Health Records" kind="health-records" addLabel="Add Record" buttonId="add-health-record-btn">
      {(records, open) => <HealthRecordsTable records={records} onOpen={open} showAnimal />}
    </RecordListPage>
  );
}

export function HealthRecordsTable({ records, onOpen, showAnimal }: {
  records: HealthRecord[];
  onOpen: (record: HealthRecord) => void;
  showAnimal?: boolean;
}) {
  return (
    <div className="glass-card table-wrapper min-w-0">
      <table className="data-table">
        <thead>
          <tr><th>Date</th>{showAnimal && <th>Animal</th>}<th>Type</th><th>Description</th><th>Severity</th><th>Diagnosis</th><th>Recorded By</th></tr>
        </thead>
        <tbody>
          {records.length === 0 ? (
            <tr><td colSpan={showAnimal ? 7 : 6} className="text-center py-8" style={{ color: 'var(--muted)' }}>No health records found</td></tr>
          ) : records.map((r) => (
            <RecordRow key={r.id} record={r} date={r.record_date} showAnimal={showAnimal} onOpen={() => onOpen(r)}>
              <td data-label="Type" className="capitalize">{r.record_type}</td>
              <td data-label="Description" className="max-w-[320px]"><CollapsibleText text={r.description} collapsedLength={88} /></td>
              <td data-label="Severity">{r.severity && <span className={`badge badge-${r.severity}`}>{r.severity}</span>}</td>
              <td data-label="Diagnosis">{r.diagnosis || '—'}</td>
              <td data-label="Recorded by">{r.recorder_name}</td>
            </RecordRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}
