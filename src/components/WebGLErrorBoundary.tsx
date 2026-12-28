import React from 'react';

interface WebGLErrorBoundaryState {
  hasError: boolean;
}

interface WebGLErrorBoundaryProps {
  children: React.ReactNode;
}

export class WebGLErrorBoundary extends React.Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  constructor(props: WebGLErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Error UI provides safe recovery without spamming console.
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#090c10] text-zinc-100 p-6 text-center gap-4">
          <h1 className="font-display text-xl tracking-[0.18em] uppercase">Meridian Drive</h1>
          <p className="text-sm text-zinc-400 max-w-sm">
            The 3D graphics engine encountered an unexpected error on this device.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-lg bg-[#2563a1] hover:bg-[#2f72b6] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Reload
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
