export default function PageSkeleton({ variant = 'list' }: { variant?: 'dashboard' | 'list' | 'cards' }) {
  return (
    <div className="page-skeleton" role="status" aria-label="Loading page content">
      <span className="skeleton skeleton-title" />
      <span className="skeleton skeleton-subtitle" />
      <div className={`skeleton-grid skeleton-grid-${variant}`}>
        {Array.from({ length: variant === 'dashboard' ? 4 : 3 }, (_, index) => (
          <div className="skeleton-card" key={index}>
            <span className="skeleton skeleton-icon" />
            <span className="skeleton skeleton-line" />
            <span className="skeleton skeleton-line skeleton-line-short" />
          </div>
        ))}
      </div>
    </div>
  );
}
