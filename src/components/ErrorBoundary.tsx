import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  declare props: Props;
  declare state: State;
  declare setState: (state: Partial<State> | ((prevState: State) => Partial<State>)) => void;

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      errorInfo: null,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('VisionFlow Uncaught Error Boundary caught an exception:', error, errorInfo);
    this.setState({
      error,
      errorInfo,
    });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetStorage = () => {
    try {
      localStorage.removeItem('visionflow_images');
      sessionStorage.clear();
    } catch {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#090d16] text-zinc-200 p-6 select-none font-sans">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950/95 p-8 shadow-2xl backdrop-blur-xl text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <AlertTriangle className="h-7 w-7" />
            </div>

            <h1 className="text-lg font-bold text-white tracking-tight">
              Application Encountered a Problem
            </h1>
            <p className="mt-2 text-xs text-zinc-400">
              VisionFlow caught an unexpected error. Your files on disk are completely safe.
            </p>

            {this.state.error && (
              <div className="mt-4 rounded-xl border border-rose-950/50 bg-rose-950/20 p-3 text-left">
                <p className="font-mono text-xs text-rose-300 break-words font-semibold">
                  {this.state.error.message || String(this.state.error)}
                </p>
                {this.state.error.stack && (
                  <pre className="mt-2 text-[10px] text-zinc-500 font-mono overflow-x-auto max-h-32 modern-scrollbar">
                    {this.state.error.stack}
                  </pre>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3 justify-center">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-sky-500/20 transition-all active:scale-95"
              >
                <RefreshCw className="h-4 w-4" />
                Reload VisionFlow
              </button>

              <button
                type="button"
                onClick={this.handleResetStorage}
                className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 px-4 py-2.5 text-xs font-medium text-zinc-300 transition-all active:scale-95"
                title="Clears browser memory cache and re-syncs database"
              >
                <Trash2 className="h-4 w-4 text-zinc-400" />
                Clear Session Cache & Recover
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
