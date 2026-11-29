import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error.message || 'An unexpected error occurred.';
    let readable = raw;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === 'string') {
        readable = parsed.error;
      }
    } catch {
      // Plain error message
    }
    const isQuotaError = readable.toLowerCase().includes('quota exceeded');
    return {
      hasError: true,
      errorMessage: readable,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App ErrorBoundary caught error:', error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '', isQuotaError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#EDF2EE] flex items-center justify-center p-4">
          <div className="w-full max-w-[400px] rounded-2xl bg-white border border-[#DCE5DF] p-6 text-center space-y-4 shadow-lg">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#14231B]">
                {this.state.isQuotaError
                  ? 'Daily Database Quota Reached'
                  : 'Something went wrong'}
              </h2>
              <p className="text-xs text-[#52635A] mt-1.5 leading-relaxed">
                {this.state.isQuotaError
                  ? 'Your Firestore free-tier daily quota has been reached. Quota resets tomorrow, or you can upgrade your plan in the Firebase Console.'
                  : 'We encountered a problem syncing with Firestore. Please try reloading the app.'}
              </p>
              <p className="mt-3 p-2.5 rounded-xl bg-[#F8FAF8] border border-[#E2EAE4] font-mono text-[11px] text-[#52635A] break-words">
                {this.state.errorMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[46px] rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-display font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
