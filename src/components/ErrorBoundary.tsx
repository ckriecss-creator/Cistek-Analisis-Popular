import React from 'react';
import {AlertTriangle, RefreshCw} from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {hasError: true, message: error?.message || 'Error inesperado'};
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-steam-bg text-steam-text flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-steam-topbar border border-steam-neg/50 rounded-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-steam-negBg/40 border border-steam-neg flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-steam-neg" />
              </div>
              <div>
                <h2 className="text-base font-black text-white">
                  Ocurrió un problema inesperado
                </h2>
                <p className="text-xs text-steam-muted">
                  Cisteks Studio Analysis protegió tus datos locales.
                </p>
              </div>
            </div>
            <p className="text-xs bg-[#101822] border border-white/10 rounded p-3 text-steam-text break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full btn-steam-blue py-2.5 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
