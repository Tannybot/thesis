import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { failed: boolean };
const chunkRetryKey = 'herdscan-chunk-retry';

function isChunkLoadError(error: Error): boolean {
  return /failed to fetch dynamically imported module|importing a module script failed|loading chunk .* failed|chunkloaderror/i.test(error.message);
}

export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error('Page rendering failed', error.name, info.componentStack);
    if (!isChunkLoadError(error)) return;

    try {
      const route = window.location.pathname;
      const previous = JSON.parse(sessionStorage.getItem(chunkRetryKey) || 'null') as { route?: string; at?: number } | null;
      if (previous?.route === route && Date.now() - (previous.at || 0) < 60_000) return;
      sessionStorage.setItem(chunkRetryKey, JSON.stringify({ route, at: Date.now() }));
      window.location.reload();
    } catch {
      // Keep the recovery panel visible if storage is unavailable.
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="min-h-screen flex items-center justify-center p-6">
          <div className="glass-card p-8 text-center max-w-lg" role="alert">
            <h1 className="text-xl font-semibold">This page could not be displayed.</h1>
            <p className="mt-3" style={{ color: 'var(--muted)' }}>Please reload the page. If the problem continues, contact your administrator.</p>
            <button type="button" className="btn btn-primary mt-5" onClick={() => window.location.reload()}>Reload page</button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
