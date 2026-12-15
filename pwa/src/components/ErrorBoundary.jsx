import React from 'react';

const RELOAD_FLAG = 'syncro_chunk_reload_at';

// Detecta errores de carga de chunks dinámicos (deploy nuevo o red inestable)
export function isChunkLoadError(error) {
  const msg = String(error?.message || error || '');
  return (
    error?.name === 'ChunkLoadError' ||
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Unable to preload CSS')
  );
}

// Recarga la página una sola vez cada 30s para evitar bucles infinitos
export function reloadOnceForChunkError() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_FLAG) || 0);
    if (Date.now() - last < 30000) return false;
    sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
  } catch {
    // sessionStorage no disponible: recargar igual
  }
  window.location.reload();
  return true;
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.handleRetry = this.handleRetry.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
    if (isChunkLoadError(error)) {
      reloadOnceForChunkError();
    }
  }

  handleRetry() {
    this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const fullScreen = this.props.fullScreen;
    const chunkError = isChunkLoadError(error);

    return (
      <div className={fullScreen ? 'min-h-screen bg-zinc-950 flex items-center justify-center p-4' : 'w-full flex items-center justify-center p-4'}>
        <div className="glass-card w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 text-center shadow-2xl flex flex-col gap-4">
          <h2 className="text-lg font-bold text-white">Algo salió mal</h2>
          <p className="text-sm text-zinc-400">
            {chunkError
              ? 'Hay una nueva versión de Syncro o se perdió la conexión. Recarga la página para continuar.'
              : 'Ocurrió un error al mostrar esta sección. Puedes reintentar o recargar la página.'}
          </p>
          <div className="flex gap-3 justify-center">
            {!chunkError && (
              <button
                type="button"
                onClick={this.handleRetry}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-widest transition-colors"
              >
                Reintentar
              </button>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-widest transition-colors"
            >
              Recargar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
