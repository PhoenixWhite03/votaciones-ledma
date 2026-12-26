/**
 * Panel administrativo principal (`/admin`).
 * Consume exclusivamente `adminApiClient` (endpoints SSR `/api/admin/*`).
 */

import { useState, type SubmitEvent } from 'react';
import { ExternalLink, LogOut, Plus } from 'lucide-react';
import type { AdminDashboardData } from '@core/types';
import { adminApiClient } from '@core/services/adminApiClient';
import { CategoriesTab } from './CategoriesTab';
import { CensusTab } from './CensusTab';
import { CeremonyTab } from './CeremonyTab';
import { QuorumResultsTab } from './QuorumResultsTab';
import { SettingsTab } from './SettingsTab';

type AdminTab = 'censo' | 'cargos' | 'quorum' | 'ceremonia' | 'configuracion';

export interface AdminAppProps {
  initialData: AdminDashboardData;
  siteUrl: string;
}

export function AdminApp({ initialData, siteUrl }: AdminAppProps) {
  const [data, setData] = useState<AdminDashboardData>(initialData);
  const [tab, setTab] = useState<AdminTab>('censo');
  const [refreshing, setRefreshing] = useState(false);
  const [showNewEvent, setShowNewEvent] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [error, setError] = useState<string | null>(null);

  const evento = data.eventoActivo;

  const refresh = async (eventoId?: string | null) => {
    setRefreshing(true);
    setError(null);
    try {
      const next = await adminApiClient.getDashboard(eventoId ?? evento?.id ?? null);
      setData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error recargando panel.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateEvento = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSlug.trim()) return;
    setError(null);
    try {
      const created = await adminApiClient.createEvento({
        titulo: newTitle,
        slug: newSlug,
        descripcion: newDesc || null,
        activo: true,
        resultados_publicos: false,
      });
      setShowNewEvent(false);
      setNewTitle('');
      setNewSlug('');
      setNewDesc('');
      await refresh(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando evento.');
    }
  };

  const handleToggleEvento = async (field: 'activo' | 'resultados_publicos') => {
    if (!evento) return;
    setError(null);
    try {
      await adminApiClient.updateEvento(evento.id, { [field]: !evento[field] });
      await refresh(evento.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando evento.');
    }
  };

  const handleLogout = async () => {
    await adminApiClient.logout();
    window.location.reload();
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col">
      {/* Header */}
      <header className="hairline-b bg-[var(--bg-surface)] px-4 py-3 md:px-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <a
            href="/"
            className="font-mono-tech text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            ← SITIO
          </a>
          <span className="font-display text-xl leading-none">
            ADMIN // <span className="text-[var(--accent)]">LEDMA</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={evento?.id ?? ''}
            onChange={(e) => void refresh(e.target.value)}
            className="bg-[var(--bg-primary)] hairline-strong px-3 py-1.5 font-mono-tech text-[10px] text-[var(--text-primary)]"
          >
            {data.eventos.length === 0 && <option value="">SIN EVENTOS</option>}
            {data.eventos.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.titulo} ({ev.slug})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewEvent((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 hairline-strong font-mono-tech text-[10px] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <Plus className="size-3" />
            EVENTO
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1 px-3 py-1.5 hairline-all font-mono-tech text-[10px] text-[var(--text-muted)] hover:text-[var(--accent-alt)] hover:border-[var(--accent-alt)]"
          >
            <LogOut className="size-3" />
            SALIR
          </button>
        </div>
      </header>

      {/* Formulario crear evento */}
      {showNewEvent && (
        <form
          onSubmit={(e) => void handleCreateEvento(e)}
          className="px-4 py-5 md:px-8 hairline-b bg-[var(--bg-elevated)] space-y-3"
        >
          <p className="font-mono-tech text-[10px] text-[var(--accent)]">
            CREAR NUEVO EVENTO AGNÓSTICO
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Título (ej. Premios Anuales 2027)"
              required
              className="bg-[var(--bg-primary)] hairline-strong px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="Slug (ej. premios-2027)"
              required
              className="bg-[var(--bg-primary)] hairline-strong px-3.5 py-2.5 text-sm font-mono"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Descripción breve (opcional)"
              className="bg-[var(--bg-primary)] hairline-strong px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewEvent(false)}
              className="px-4 py-2 hairline-strong font-mono-tech text-[10px]"
            >
              CANCELAR
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[10px] font-bold"
            >
              CREAR EVENTO
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="mx-4 mt-4 md:mx-8 p-3 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
          {error}
        </div>
      )}

      {!evento ? (
        <main className="p-10 text-center space-y-4">
          <p className="font-display text-4xl">SIN EVENTOS CREADOS</p>
          <p className="text-sm text-[var(--text-muted)]">
            Crea tu primer evento arriba o ejecuta el bloque de datos de prueba en `supabase/schema.sql`.
          </p>
        </main>
      ) : (
        <>
          {/* Barra de controles del evento */}
          <div className="px-4 py-4 md:px-8 hairline-b bg-[var(--bg-primary)] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-3xl leading-none truncate">
                  {evento.titulo}
                </h1>
                <a
                  href={`/${evento.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono-tech text-[10px] text-[var(--text-muted)] hover:text-[var(--accent)]"
                >
                  /{evento.slug}
                  <ExternalLink className="size-3" />
                </a>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleToggleEvento('activo')}
                className={`px-3.5 py-2 font-mono-tech text-[10px] font-bold ${
                  evento.activo
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'hairline-all text-[var(--text-muted)]'
                }`}
              >
                VOTACIÓN: {evento.activo ? 'ACTIVA' : 'CERRADA'}
              </button>
              <button
                type="button"
                onClick={() => void handleToggleEvento('resultados_publicos')}
                className={`px-3.5 py-2 font-mono-tech text-[10px] font-bold ${
                  evento.resultados_publicos
                    ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                    : 'hairline-all text-[var(--text-muted)]'
                }`}
              >
                RESULTADOS PÚBLICOS: {evento.resultados_publicos ? 'SÍ' : 'NO'}
              </button>
            </div>
          </div>

          {/* Pestañas */}
          <nav className="px-4 md:px-8 hairline-b bg-[var(--bg-surface)] flex overflow-x-auto">
            {(
              [
                { id: 'censo', label: `01 // CENSO (${data.miembros.length})` },
                { id: 'cargos', label: `02 // CARGOS Y ENCUESTAS (${data.categorias.length})` },
                { id: 'quorum', label: '03 // QUÓRUM Y ESCRUTINIO' },
                { id: 'ceremonia', label: '04 // CEREMONIA' },
                { id: 'configuracion', label: '05 // CONFIGURACIÓN' },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-5 py-4 font-mono-tech text-[11px] shrink-0 hairline-r transition-colors ${
                    active
                      ? 'bg-[var(--bg-primary)] text-[var(--accent)] font-bold border-b-2 border-b-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Contenido de pestaña */}
          <main className="flex-1 px-4 py-6 md:px-8 md:py-8 max-w-7xl w-full mx-auto">
            {tab === 'censo' && (
              <CensusTab
                evento={evento}
                eventos={data.eventos}
                miembros={data.miembros}
                siteUrl={siteUrl}
                onRefresh={() => refresh(evento.id)}
              />
            )}
            {tab === 'cargos' && (
              <CategoriesTab
                evento={evento}
                miembros={data.miembros}
                categorias={data.categorias}
                onRefresh={() => refresh(evento.id)}
              />
            )}
            {tab === 'quorum' && (
              <QuorumResultsTab
                evento={evento}
                miembros={data.miembros}
                resultados={data.resultados}
                refreshing={refreshing}
                onRefresh={() => refresh(evento.id)}
              />
            )}
            {tab === 'ceremonia' && (
              <CeremonyTab
                evento={evento}
                categorias={data.categorias}
                onRefresh={() => refresh(evento.id)}
              />
            )}
            {tab === 'configuracion' && (
              <SettingsTab
                evento={evento}
                miembros={data.miembros}
                categorias={data.categorias}
                resultados={data.resultados}
                onRefresh={() => refresh(evento.id)}
                onDeleted={async () => {
                  setTab('censo');
                  const next = await adminApiClient.getDashboard(null);
                  setData(next);
                }}
              />
            )}
          </main>
        </>
      )}
    </div>
  );
}
