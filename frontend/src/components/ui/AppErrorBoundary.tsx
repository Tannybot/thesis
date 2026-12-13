import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { failed: boolean };

export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page rendering failed', error, info);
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
