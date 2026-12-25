/**
 * Selector buscable / autocomplete para categorías en modo `'encuesta_nominacion'`.
 * Alimentado por miembros con `es_elegible = true`, permitiendo auto-sugerirse
 * o elegir "Sin sugerencia" cuando `permite_voto_blanco = true`.
 */

import { useMemo, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import { Check, FileText, Search, X } from 'lucide-react';
import type { CategoriaConOpciones, MiembroElegible } from '@core/types';
import { getMonogram } from '@core/utils/photos';
import { animateConfirmStamp } from '../animations/stageAnimations';

export interface SurveyNominatorProps {
  categoria: CategoriaConOpciones;
  index: number;
  elegibles: MiembroElegible[];
  currentVoterId?: string | null;
  selectedMemberId: string | null;
  isBlankConfirmed: boolean;
  isConfirmed: boolean;
  disabled?: boolean;
  onConfirmMember: (miembroId: string | null, esVotoBlanco: boolean) => void;
  onOpenRoleDuties: () => void;
}

export function SurveyNominator({
  categoria,
  index,
  elegibles,
  currentVoterId,
  selectedMemberId,
  isBlankConfirmed,
  isConfirmed,
  disabled = false,
  onConfirmMember,
  onOpenRoleDuties,
}: SurveyNominatorProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const [query, setQuery] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(selectedMemberId);

  const { contextSafe } = useGSAP(() => {}, { scope: containerRef });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return elegibles;
    return elegibles.filter(
      (m) =>
        m.nombre.toLowerCase().includes(q) ||
        (m.bio_base?.toLowerCase().includes(q) ?? false),
    );
  }, [elegibles, query]);

  const confirmedMember = useMemo(
    () => elegibles.find((m) => m.id === selectedMemberId) ?? null,
    [elegibles, selectedMemberId],
  );

  const pendingMember = useMemo(
    () => elegibles.find((m) => m.id === pendingId) ?? null,
    [elegibles, pendingId],
  );

  const handleConfirm = contextSafe((memberId: string | null, isBlank: boolean) => {
    if (disabled) return;
    animateConfirmStamp(confirmBtnRef.current);
    setPendingId(isBlank ? null : memberId);
    onConfirmMember(memberId, isBlank);
  });

  return (
    <section
      id={`cat-${categoria.id}`}
      ref={containerRef}
      data-scroll-section
      className="hairline-b bg-[var(--bg-primary)] scroll-mt-14"
    >
      {/* Encabezado */}
      <div className="px-4 py-5 md:px-8 md:py-7 hairline-b bg-[var(--bg-surface)] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-2">
            <span className="font-mono-tech text-[10px] px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-ink)] font-bold">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="font-mono-tech text-[11px] text-[var(--accent)]">
              {categoria.etiqueta_tipo}
            </span>
            {isConfirmed && (
              <span className="font-mono-tech text-[10px] px-2 py-0.5 border border-[var(--accent)] text-[var(--accent)] flex items-center gap-1">
                <Check className="size-3" strokeWidth={2.5} />
                {isBlankConfirmed
                  ? 'SIN SUGERENCIA'
                  : `SUGERIDO: ${confirmedMember?.nombre ?? 'CONFIRMADO'}`}
              </span>
            )}
          </div>
          <h2 className="font-display text-[clamp(2.2rem,5.5vw,4.25rem)] leading-[0.92] text-[var(--text-primary)]">
            {categoria.titulo}
          </h2>
          {categoria.descripcion && (
            <p className="mt-2.5 max-w-2xl text-sm md:text-base text-[var(--text-muted)] leading-relaxed">
              {categoria.descripcion}
            </p>
          )}
        </div>

        {categoria.funciones_detalladas && (
          <button
            type="button"
            onClick={onOpenRoleDuties}
            className="self-start md:self-auto inline-flex items-center gap-2 hairline-strong px-4 py-2.5 font-mono-tech text-[11px] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors shrink-0"
          >
            <FileText className="size-3.5" />
            VER FUNCIONES DEL CARGO
          </button>
        )}
      </div>

      {/* Buscador y lista elegible */}
      <div className="px-4 py-6 md:px-8 md:py-8 max-w-5xl">
        <div className="relative">
          <Search className="size-4 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar miembro elegible por nombre..."
            disabled={disabled}
            className="w-full bg-[var(--bg-surface)] hairline-strong pl-11 pr-10 py-4 text-sm md:text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] disabled:opacity-50"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-[var(--border-rigid)] max-h-[380px] overflow-y-auto">
          {filtered.map((member) => {
            const isSelected = pendingId === member.id;
            const isSaved = isConfirmed && !isBlankConfirmed && selectedMemberId === member.id;
            const isSelf = Boolean(currentVoterId && member.id === currentVoterId);

            return (
              <button
                key={member.id}
                type="button"
                disabled={disabled}
                onClick={() => setPendingId(member.id)}
                className={`p-3.5 hairline-r hairline-b text-left flex items-center gap-3 transition-colors disabled:opacity-50 ${
                  isSelected
                    ? 'bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="size-12 shrink-0 hairline-all overflow-hidden bg-[var(--bg-primary)] flex items-center justify-center">
                  {member.foto_url ? (
                    <img
                      src={member.foto_url}
                      alt={member.nombre}
                      loading="lazy"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <span className="font-display text-lg text-[var(--text-primary)]">
                      {getMonogram(member.nombre)}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p
                      className={`font-display text-base leading-none truncate ${
                        isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {member.nombre}
                    </p>
                    {isSelf && (
                      <span className="font-mono-tech text-[9px] px-1 py-0.5 bg-[var(--accent)] text-[var(--accent-ink)] font-bold shrink-0">
                        TÚ
                      </span>
                    )}
                  </div>
                  {member.bio_base && (
                    <p className="mt-1 text-xs text-[var(--text-muted)] line-clamp-1">
                      {member.bio_base}
                    </p>
                  )}
                </div>

                {isSaved && (
                  <Check className="size-4 text-[var(--accent)] shrink-0" strokeWidth={3} />
                )}
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="col-span-full p-6 hairline-r hairline-b text-center font-mono-tech text-xs text-[var(--text-muted)]">
              NO SE ENCONTRARON MIEMBROS ELEGIBLES PARA «{query}»
            </div>
          )}
        </div>

        {/* Acciones de confirmación */}
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <button
            ref={confirmBtnRef}
            type="button"
            disabled={disabled || !pendingId}
            onClick={() => handleConfirm(pendingId, false)}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-4 font-mono-tech text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Check className="size-4" strokeWidth={2.75} />
            {pendingMember
              ? `CONFIRMAR SUGERENCIA: ${pendingMember.nombre.toUpperCase()}`
              : 'SELECCIONA UNA PERSONA'}
          </button>

          {categoria.permite_voto_blanco && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleConfirm(null, true)}
              className={`inline-flex items-center justify-center gap-2 px-5 py-4 font-mono-tech text-xs transition-colors disabled:opacity-45 ${
                isConfirmed && isBlankConfirmed
                  ? 'bg-[var(--text-primary)] text-[var(--bg-primary)] font-bold'
                  : 'hairline-strong text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]'
              }`}
            >
              {isConfirmed && isBlankConfirmed && <Check className="size-3.5" strokeWidth={3} />}
              SIN SUGERENCIA
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
