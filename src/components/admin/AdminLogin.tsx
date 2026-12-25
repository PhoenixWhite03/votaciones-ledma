/**
 * Acceso al panel `/admin` validado contra `ADMIN_PASSWORD` vía cookie SSR HTTP-only.
 */

import { useState, type SubmitEvent } from 'react';
import { Lock } from 'lucide-react';
import { adminApiClient } from '@core/services/adminApiClient';

export function AdminLogin() {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!password.trim()) return;

    setLoading(true);
    setError(null);

    try {
      await adminApiClient.login(password);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col justify-between">
      <header className="hairline-b px-5 py-4 md:px-10 flex items-center justify-between">
        <a
          href="/"
          className="font-mono-tech text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          ← VOLVER AL INICIO
        </a>
        <span className="font-mono-tech text-[11px] text-[var(--accent-alt)]">
          ÁREA RESTRINGIDA // SSR
        </span>
      </header>

      <main className="px-5 py-16 flex items-center justify-center">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="w-full max-w-md hairline-strong bg-[var(--bg-surface)] p-6 md:p-8 space-y-6"
        >
          <div>
            <div className="inline-flex items-center gap-2 font-mono-tech text-[10px] text-[var(--accent)] mb-2">
              <Lock className="size-3.5" />
              AUTENTICACIÓN REQUERIDA
            </div>
            <h1 className="font-display text-4xl leading-none">
              PANEL ADMIN
            </h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Ingresa la contraseña definida en `ADMIN_PASSWORD` para gestionar
              eventos, censo, galería de fotos y escrutinio.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="admin-password"
              className="block font-mono-tech text-[10px] text-[var(--text-muted)]"
            >
              CONTRASEÑA ADMINISTRATIVA
            </label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              autoFocus
              required
              className="w-full bg-[var(--bg-primary)] hairline-strong px-4 py-3.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {error && (
            <div className="p-3 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-xs font-bold hover:opacity-90 disabled:opacity-50"
          >
            {loading ? 'VERIFICANDO...' : 'INGRESAR AL PANEL'}
          </button>
        </form>
      </main>

      <footer className="hairline-t px-5 py-4 md:px-10 font-mono-tech text-[10px] text-[var(--text-muted)]">
        SESIÓN FIRMADA CON HMAC-SHA256 // COOKIE HTTP-ONLY
      </footer>
    </div>
  );
}
