import React from 'react';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'An unexpected rendering error interrupted LOFI QUEST.';
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[LOFI QUEST] Unhandled UI error:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="w-screen h-screen bg-[#071121] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border-2 border-cyan-400/50 bg-[#0d1f3d] p-6 shadow-2xl text-center space-y-4">
          <h1 className="font-display font-bold text-2xl text-amber-300">
            Something went wrong
          </h1>
          <p className="text-sm text-sky-100/90 leading-relaxed">
            LOFI QUEST hit an unexpected snag. Your saved progress is safe — reload the page to jump back in.
          </p>
          {this.state.message && (
            <p className="text-xs font-mono text-rose-200/80 bg-[#071121]/80 rounded-lg px-3 py-2 break-words">
              {this.state.message}
            </p>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="gold-cta px-6 py-2.5 rounded-xl font-display font-bold text-base text-[#131d33] tracking-wide"
          >
            RELOAD GAME
          </button>
        </div>
      </div>
    );
  }
}
