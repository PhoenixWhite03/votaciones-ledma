/**
 * Pestaña 04: Control del Modo Presentación / Ceremonia en Vivo.
 * Permite elegir qué categorías se anuncian, reordenarlas con Subir/Bajar
 * y abrir la vista protegida `/admin/presentacion/[slug]`.
 */

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff } from 'lucide-react';
import type { CategoriaConOpciones, Evento, OrdenPresentacionItem } from '@core/types';
import { adminApiClient } from '@core/services/adminApiClient';

export interface CeremonyTabProps {
  evento: Evento;
  categorias: CategoriaConOpciones[];
  onRefresh: () => Promise<void>;
}

function sortByPresentation(list: CategoriaConOpciones[]): CategoriaConOpciones[] {
  return [...list].sort((a, b) => {
    const diff = a.orden_presentacion - b.orden_presentacion;
    return diff !== 0 ? diff : a.orden - b.orden;
  });
}

export function CeremonyTab({ evento, categorias, onRefresh }: CeremonyTabProps) {
  const [items, setItems] = useState<CategoriaConOpciones[]>(() =>
    sortByPresentation(categorias),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setItems(sortByPresentation(categorias));
  }, [categorias]);

  const activeCount = items.filter((cat) => cat.incluir_en_presentacion).length;

  const persistOrder = async (nextList: CategoriaConOpciones[]) => {
    const normalized = nextList.map((cat, idx) => ({
      ...cat,
      orden_presentacion: idx + 1,
    }));

    setItems(normalized);
    setSaving(true);
    setError(null);
    setSavedNotice(false);

    const payload: OrdenPresentacionItem[] = normalized.map((cat) => ({
      id: cat.id,
      orden_presentacion: cat.orden_presentacion,
      incluir_en_presentacion: cat.incluir_en_presentacion,
    }));

    try {
      await adminApiClient.updatePresentationOrder(payload);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1800);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar el orden de presentación.',
      );
      setItems(sortByPresentation(categorias));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleInclude = (id: string) => {
    const next = items.map((cat) =>
      cat.id === id
        ? { ...cat, incluir_en_presentacion: !cat.incluir_en_presentacion }
        : cat,
    );
    void persistOrder(next);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    void persistOrder(next);
  };

  let announcementCounter = 0;

  return (
    <div className="space-y-8">
      {/* Cabecera destacada y CTA */}
      <div className="hairline-strong border-[var(--accent)] bg-[var(--bg-surface)] p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <p className="font-mono-tech text-[10px] text-[var(--accent)]">
            MODO PROYECTOR // RUTA PROTEGIDA SSR
          </p>
          <h2 className="font-display text-3xl md:text-4xl leading-none">
            CEREMONIA Y PRESENTACIÓN EN VIVO
          </h2>
          <p className="text-sm text-[var(--text-muted)] max-w-2xl">
            Activa únicamente las categorías que anunciarás en pantalla y define el
            orden dramático exacto. Esta vista solo abre con tu sesión de administrador,
            así puedes presentar sin hacer públicos los resultados antes de tiempo.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
          {activeCount > 0 ? (
            <a
              href={`/admin/presentacion/${evento.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-6 py-4 font-mono-tech text-xs font-bold hover:opacity-90 transition-opacity"
            >
              ABRIR MODO PRESENTACIÓN
              <ExternalLink className="size-4" />
            </a>
          ) : (
            <span className="inline-flex items-center justify-center bg-[var(--bg-elevated)] text-[var(--text-muted)] hairline-all px-6 py-4 font-mono-tech text-xs cursor-not-allowed">
              ACTIVA AL MENOS 1 CATEGORÍA
            </span>
          )}
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
            {activeCount} DE {items.length} EN EL GUION
            {saving ? ' · GUARDANDO...' : savedNotice ? ' · GUARDADO' : ''}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
          {error}
        </div>
      )}

      {/* Lista ordenable de categorías */}
      <div className="border-t border-l border-[var(--border-rigid)]">
        {items.length === 0 ? (
          <div className="p-8 hairline-r hairline-b bg-[var(--bg-surface)] text-center font-mono-tech text-xs text-[var(--text-muted)]">
            NO HAY CATEGORÍAS CREADAS PARA ESTE EVENTO.
          </div>
        ) : (
          items.map((cat, idx) => {
            const visible = cat.incluir_en_presentacion;
            const slotNumber = visible ? ++announcementCounter : null;
            const candidateCount = cat.opciones.filter((o) => !o.es_voto_blanco).length;

            return (
              <div
                key={cat.id}
                className={`hairline-r hairline-b p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                  visible
                    ? 'bg-[var(--bg-primary)]'
                    : 'bg-[var(--bg-surface)]/50 opacity-70'
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className={`w-14 h-12 shrink-0 flex flex-col items-center justify-center font-mono-tech ${
                      visible
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-bold'
                        : 'hairline-all text-[var(--text-muted)]'
                    }`}
                  >
                    <span className="text-[8px] leading-none opacity-80">
                      {visible ? 'ORDEN' : '—'}
                    </span>
                    <span className="font-display text-2xl leading-none mt-0.5">
                      {slotNumber !== null ? String(slotNumber).padStart(2, '0') : 'OFF'}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono-tech text-[9px] px-1.5 py-0.5 hairline-strong text-[var(--text-primary)]">
                        {cat.modo_votacion === 'oficial' ? 'OFICIAL' : 'CONSULTIVA'}
                      </span>
                      <span className="font-mono-tech text-[10px] text-[var(--text-muted)] truncate">
                        {cat.etiqueta_tipo}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl md:text-3xl leading-none truncate">
                      {cat.titulo}
                    </h3>
                    <p className="mt-1 font-mono-tech text-[10px] text-[var(--text-muted)]">
                      {cat.modo_votacion === 'oficial'
                        ? `${candidateCount} ${candidateCount === 1 ? 'CANDIDATO' : 'CANDIDATOS'}`
                        : 'TOP 5 MÁS MENCIONADOS (ORDEN ALFABÉTICO EN ESCENA)'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleToggleInclude(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 font-mono-tech text-[10px] font-bold transition-colors disabled:opacity-50 ${
                      visible
                        ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                        : 'hairline-strong text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                    {visible ? 'EN PRESENTACIÓN' : 'OCULTA'}
                  </button>

                  <div className="flex hairline-strong">
                    <button
                      type="button"
                      disabled={saving || idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      aria-label={`Subir ${cat.titulo}`}
                      className="px-3 py-2.5 hairline-r text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--accent)] disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      disabled={saving || idx === items.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      aria-label={`Bajar ${cat.titulo}`}
                      className="px-3 py-2.5 text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--accent)] disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Chuleta de atajos de teclado */}
      <div className="hairline-all bg-[var(--bg-surface)] p-5">
        <p className="font-mono-tech text-[10px] text-[var(--accent)] mb-3">
          CONTROLES DE TECLADO EN PROYECTOR
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          {[
            { key: '→ / ESPACIO', label: 'Avanzar / Revelar' },
            { key: '←', label: 'Retroceder paso' },
            { key: 'D', label: 'Alternar desglose' },
            { key: 'F', label: 'Pantalla completa' },
            { key: 'R', label: 'Refrescar votos' },
          ].map((shortcut) => (
            <div key={shortcut.key} className="hairline-all bg-[var(--bg-primary)] p-3">
              <p className="font-mono-tech text-[10px] text-[var(--accent)] font-bold">
                {shortcut.key}
              </p>
              <p className="mt-1 text-[var(--text-muted)]">{shortcut.label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
