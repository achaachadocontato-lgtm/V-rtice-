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
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado ao renderizar a aplicação.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center px-6">
          <div className="max-w-md w-full bg-white border border-[#E4E4E0] p-8 text-center">
            <p className="text-xs uppercase tracking-[0.2em] text-[#9A7B3C] mb-3">VÉRTICE</p>
            <h1 className="font-serif text-3xl text-[#111111] mb-3">Algo interrompeu a navegação</h1>
            <p className="text-sm text-zinc-600 mb-6 break-words">
              {this.state.message.startsWith('{')
                ? 'Erro de permissão ou comunicação com o banco de dados. Tente recarregar a página.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#111111] text-white text-xs font-medium tracking-wider uppercase hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
