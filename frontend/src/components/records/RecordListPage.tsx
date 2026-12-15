import { useEffect, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import api from '@/lib/api';
import type { RecordPage } from '@/types';
import PageHeader from '@/components/ui/PageHeader';
import PageSkeleton from '@/components/ui/PageSkeleton';
import RecordPagination from '@/components/ui/RecordPagination';
import RecordDialog from './RecordDialog';
import type { RecordKind, RecordsByKind } from './fields';

const PAGE_SIZE = 50;

type Props<K extends RecordKind> = {
  title: string;
  kind: K;
  addLabel: string;
  buttonId: string;
  children: (records: RecordsByKind[K][], open: (record: RecordsByKind[K]) => void) => ReactNode;
};

export default function RecordListPage<K extends RecordKind>({ title, kind, addLabel, buttonId, children }: Props<K>) {
  const [records, setRecords] = useState<RecordsByKind[K][]>([]);
  const [selected, setSelected] = useState<RecordsByKind[K] | 'new' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setError('');
      setLoading(true);
      try {
        const { data } = await api.get<RecordPage<RecordsByKind[K]>>(`/${kind}/`, {
          params: { page, per_page: PAGE_SIZE },
        });
        if (!active) return;
        const last = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
        if (page > last) {
          setPage(last);
          return;
        }
        setRecords(data.records);
        setTotal(data.total);
      } catch {
        if (active) setError(`Could not load ${title.toLowerCase()}.`);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [kind, title, page, revision]);

  function reload() {
    if (selected === 'new') setPage(1);
    setSelected(null);
    setRevision(value => value + 1);
  }

  return (
    <div className="page-shell">
      <PageHeader title={title}>
        <button className="btn btn-primary page-toolbar-action" onClick={() => setSelected('new')} id={buttonId} disabled={loading}>
          <Plus size={18} /> {addLabel}
        </button>
      </PageHeader>
      {error && <div className="form-error" role="alert">{error}</div>}
      {loading ? <PageSkeleton variant={kind === 'movements' ? 'cards' : undefined} /> : !error && (
        <>
          {children(records, setSelected)}
          <RecordPagination page={page} total={total} perPage={PAGE_SIZE} onChange={setPage} />
        </>
      )}
      {selected === 'new' ? (
        <RecordDialog kind={kind} onClose={() => setSelected(null)} onChanged={reload} />
      ) : selected && (
        <RecordDialog record={selected} onClose={() => setSelected(null)} onChanged={reload} />
      )}
    </div>
  );
}
