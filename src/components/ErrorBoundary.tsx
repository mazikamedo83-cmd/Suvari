import React, { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('SUVARI ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#09090B] text-[#F5F1E8] flex flex-col items-center justify-center px-6 text-center">
          <p className="text-xs tracking-[0.24em] text-[#C9A45C] mb-3">SUVARI</p>
          <h1 className="font-display text-3xl mb-3">حدث خطأ غير متوقع</h1>
          <p className="text-sm text-[#C8C1B3] max-w-md mb-6">
            An unexpected display issue occurred. Reload to restore the session.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 bg-[#C9A45C] text-[#09090B] text-sm font-medium hover:bg-[#DFBF7E] transition-colors"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
