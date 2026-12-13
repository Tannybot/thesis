import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="glass-card p-8 text-center max-w-lg">
        <h1 className="text-2xl font-semibold">Page not found</h1>
        <p className="mt-3" style={{ color: 'var(--muted)' }}>The address may have changed or the page may have been removed.</p>
        <Link to="/" className="btn btn-primary mt-5">Go to dashboard</Link>
      </div>
    </main>
  );
}
