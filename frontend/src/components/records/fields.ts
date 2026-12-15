import type { HealthRecord, Movement, Treatment, Vaccination } from '@/types';

export type RecordsByKind = {
  'health-records': HealthRecord;
  treatments: Treatment;
  vaccinations: Vaccination;
  movements: Movement;
};

export type RecordKind = keyof RecordsByKind;
export type AnimalRecord = RecordsByKind[RecordKind];

export function kindOf(record: AnimalRecord): RecordKind {
  if ('record_type' in record) return 'health-records';
  if ('treatment_type' in record) return 'treatments';
  if ('vaccine_name' in record) return 'vaccinations';
  return 'movements';
}

export type Field = {
  name: string;
  label: string;
  type?: 'date' | 'datetime-local' | 'textarea';
  options?: string[];
  required?: boolean;
  maxLength?: number;
  initial?: string;
  wide?: boolean;
};

type RecordDefinition<K extends RecordKind> = {
  title: string;
  create: string;
  fields: (Field & { name: Exclude<keyof RecordsByKind[K], keyof AnimalRecord | 'health_record_id'> })[];
};

const notes = { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 8000, wide: true } as const;
const administeredBy = { name: 'administered_by', label: 'Administered by', maxLength: 255 } as const;

export const definitions: { [K in RecordKind]: RecordDefinition<K> } = {
  'health-records': {
    title: 'Health Record',
    create: 'Add Health Record',
    fields: [
      { name: 'record_type', label: 'Record type', required: true, options: ['checkup', 'disease', 'mortality', 'observation'], initial: 'checkup' },
      { name: 'severity', label: 'Severity', options: ['low', 'medium', 'high', 'critical'], initial: 'low' },
      { name: 'record_date', label: 'Date', type: 'date', required: true },
      { name: 'diagnosis', label: 'Diagnosis', maxLength: 255 },
      { name: 'description', label: 'Description', type: 'textarea', required: true, maxLength: 8000, wide: true },
    ],
  },
  treatments: {
    title: 'Treatment',
    create: 'Log Treatment',
    fields: [
      { name: 'treatment_type', label: 'Treatment type', required: true, options: ['medication', 'surgery', 'therapy', 'other'], initial: 'medication' },
      { name: 'treatment_date', label: 'Date', type: 'date', required: true },
      { name: 'medication', label: 'Medication', maxLength: 255 },
      { name: 'dosage', label: 'Dosage', maxLength: 100 },
      administeredBy,
      { name: 'next_treatment_date', label: 'Next treatment date', type: 'date' },
      notes,
    ],
  },
  vaccinations: {
    title: 'Vaccination',
    create: 'Log Vaccination',
    fields: [
      { name: 'vaccine_name', label: 'Vaccine name', required: true, maxLength: 255 },
      { name: 'batch_number', label: 'Batch number', maxLength: 100 },
      { name: 'vaccination_date', label: 'Date', type: 'date', required: true },
      { name: 'next_due_date', label: 'Next due date', type: 'date' },
      administeredBy,
      notes,
    ],
  },
  movements: {
    title: 'Movement',
    create: 'Log Movement',
    fields: [
      { name: 'movement_type', label: 'Movement type', required: true, options: ['transport', 'transfer', 'sale', 'slaughter'], initial: 'transport' },
      { name: 'transport_method', label: 'Transport method', options: ['truck', 'rail', 'walk', 'other'], initial: 'truck', maxLength: 100 },
      { name: 'from_location', label: 'From location', required: true, maxLength: 255 },
      { name: 'to_location', label: 'To location', required: true, maxLength: 255 },
      { name: 'departure_date', label: 'Departure date', type: 'datetime-local', required: true },
      { name: 'arrival_date', label: 'Arrival date', type: 'datetime-local' },
      { name: 'handler', label: 'Handler', maxLength: 255 },
      { name: 'purpose', label: 'Purpose', maxLength: 255 },
      { name: 'buyer_info', label: 'Buyer information', maxLength: 500, wide: true },
      notes,
    ],
  },
};

// The database returns UTC timestamps without an offset. Local form inputs need wall time.
export function timestamp(value: string) {
  return new Date(/Z|[+-]\d\d:\d\d$/.test(value) ? value : value + 'Z');
}

function localInput(value: string) {
  const date = timestamp(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function initialValues(fields: Field[], record?: AnimalRecord): Record<string, string> {
  const data = new Map<string, unknown>(Object.entries(record ?? {}));
  return Object.fromEntries(fields.map(field => {
    const value = String((record ? data.get(field.name) : field.initial) ?? '');
    return [field.name, field.type === 'datetime-local' && value ? localInput(value) : value];
  }));
}
