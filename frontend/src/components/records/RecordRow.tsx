import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { definitions, kindOf, type AnimalRecord } from './fields';

export function RecordTrigger({ record, onOpen, children }: {
  record: AnimalRecord;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog"
      aria-label={`View ${definitions[kindOf(record)].title} #${record.id} for ${record.animal_uid}`}
      className="inline-flex items-center gap-1 cursor-pointer text-left font-semibold hover:underline"
      style={{ color: 'var(--emerald)' }}>
      {children}<ChevronRight size={15} className="shrink-0" aria-hidden="true" />
    </button>
  );
}

export default function RecordRow({ record, date, onOpen, showAnimal, children }: {
  record: AnimalRecord;
  date: string;
  onOpen: () => void;
  showAnimal?: boolean;
  children: ReactNode;
}) {
  return (
    <tr className="cursor-pointer" onClick={event => {
      if (!(event.target as Element).closest('button, a')) onOpen();
    }}>
      <td data-label="Date" className="whitespace-nowrap">
        <RecordTrigger record={record} onOpen={onOpen}>{date}</RecordTrigger>
      </td>
      {showAnimal && <td data-label="Animal" className="font-mono text-sm" style={{ color: 'var(--emerald)' }}>{record.animal_uid}</td>}
      {children}
    </tr>
  );
}
