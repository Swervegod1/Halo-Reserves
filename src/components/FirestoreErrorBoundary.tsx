import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class FirestoreErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Halo Reserve UI Boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#05070B] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#F59E0B]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="font-display text-lg font-bold text-white">
                Something Interrupted Your Session
              </h1>
            </div>
            <p className="text-sm text-[#8B95A7] leading-relaxed">
              Your local Halo Reserve state is safe. Click reload to recover cleanly.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Halo Reserve
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
