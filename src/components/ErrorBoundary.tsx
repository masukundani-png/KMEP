import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('Workspace ErrorBoundary caught:', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  override render() {
    if (this.state.hasError) {
      let parsedError = this.state.message;
      let isQuotaError = false;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          parsedError = parsed.error;
        }
      } catch {
        // Keep plain message
      }
      if (parsedError.toLowerCase().includes('quota exceeded')) {
        isQuotaError = true;
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] dark:bg-[#05070C] bg-architectural-grid p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isQuotaError ? 'Daily Firestore Quota Reached' : 'Workspace Error'}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words">
              {isQuotaError
                ? 'The free-tier daily Firestore quota has been reached. Quotas reset daily at midnight Pacific.'
                : parsedError}
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reload Workspace</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
