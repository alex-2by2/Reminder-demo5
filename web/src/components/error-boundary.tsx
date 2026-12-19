import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

type Props = { children: ReactNode };
type State = { hasError: boolean };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Easy Life Tools UI error", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-frame flex min-h-[75dvh] items-center justify-center">
          <section className="glass-card w-full max-w-md p-6 text-center" role="alert">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-500/10 text-amber-600"><AlertTriangle size={22} /></span>
            <h1 className="mt-4 text-lg font-extrabold">Something went wrong</h1>
            <p className="mt-2 text-sm muted">Your saved tasks have not been intentionally cleared. Reload the app to try again.</p>
            <button className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-sm font-bold text-white" onClick={() => window.location.reload()}><RefreshCw size={16} /> Reload app</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
