export default function RecordPagination({ page, total, perPage, onChange }: {
  page: number;
  total: number;
  perPage: number;
  onChange: (page: number) => void;
}) {
  const pageCount = Math.ceil(total / perPage);
  if (pageCount <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-3" aria-label="Record pages">
      <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="text-sm" style={{ color: 'var(--muted)' }}>Page {page} of {pageCount}</span>
      <button type="button" className="btn btn-secondary btn-sm" disabled={page >= pageCount} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  );
}
