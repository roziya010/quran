import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F1E7] dark:bg-[#071D17] p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-6">
            <h2 className="font-display text-2xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
              Application Recovery Needed
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Your memorized Ayahs and recitation logs remain safely stored in IndexedDB. Reload the page to continue.
            </p>
            <p className="mt-3 text-xs font-mono text-red-700 dark:text-red-400 break-words">
              {this.state.message.slice(0, 220)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#063D2E] hover:bg-[#084C39] text-white py-2.5 px-4 text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
