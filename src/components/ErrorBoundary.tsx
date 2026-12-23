import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('SculkDock Uncaught Component Error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-obsidian-950/95 backdrop-blur-xl select-none">
          <div className="max-w-md w-full bg-obsidian-900 border border-red-500/30 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center space-x-3 text-red-400">
              <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-500/20">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <div>
                <h3 className="font-bold text-white text-sm">
                  {this.props.fallbackTitle || 'Component Error Detected'}
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">SculkDock Safety Shield</p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-obsidian-950 border border-obsidian-800 text-[11px] font-mono text-red-300 max-h-32 overflow-y-auto break-all whitespace-pre-wrap">
              {this.state.error?.message || 'An unexpected runtime error occurred.'}
              {this.state.error?.stack ? `\n\n${this.state.error.stack.split('\n').slice(0, 4).join('\n')}` : ''}
            </div>

            <p className="text-xs text-slate-400">
              The engine safely prevented a crash. You can reload the view or return to the main dashboard.
            </p>

            <div className="flex items-center space-x-3 pt-2">
              <button
                onClick={this.handleReset}
                className="flex-1 py-2 px-3 rounded-xl bg-obsidian-800 hover:bg-obsidian-750 text-white font-medium text-xs border border-obsidian-700 flex items-center justify-center space-x-2 transition"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Dismiss</span>
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 py-2 px-3 rounded-xl bg-primary hover:bg-accent-bright text-obsidian-950 font-bold text-xs flex items-center justify-center space-x-2 transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Reload App</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
