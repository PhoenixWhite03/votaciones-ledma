/**
 * Resumen final de boleta con envío atómico y pantalla de confirmación oficial.
 */

import { Check, Lock, ShieldCheck } from 'lucide-react';
import type {
  CategoriaConOpciones,
  EstadoBoleta,
  MiembroElegible,
} from '@core/types';
import type { BallotSubmitState } from '@core/hooks';
import { scrollToSection } from '../animations/scrollChoreography';

export interface BallotSummaryProps {
  categorias: CategoriaConOpciones[];
  elegibles: MiembroElegible[];
  estadoBoleta: EstadoBoleta;
  canVote: boolean;
  submitState: BallotSubmitState;
  submitError: string | null;
  onSubmit: () => void;
}

export function BallotSummary({
  categorias,
  elegibles,
  estadoBoleta,
  canVote,
  submitState,
  submitError,
  onSubmit,
}: BallotSummaryProps) {
  const isSuccess = submitState === 'success';
  const isSubmitting = submitState === 'submitting';

  const getSelectionLabel = (cat: CategoriaConOpciones): { label: string; isDone: boolean } => {
    const sel = estadoBoleta.selecciones[cat.id];
    if (!sel || !sel.confirmado) {
      return { label: 'PENDIENTE', isDone: false };
    }
    if (cat.modo_votacion === 'oficial') {
      const opt = cat.opciones.find((o) => o.id === sel.opcion_id);
      return { label: opt?.nombre ?? 'SELECCIONADO', isDone: true };
    }
    if (sel.es_voto_blanco || !sel.miembro_sugerido_id) {
      return { label: 'SIN SUGERENCIA', isDone: true };
    }
    const member = elegibles.find((m) => m.id === sel.miembro_sugerido_id);
    return { label: member?.nombre ?? 'CONFIRMADO', isDone: true };
  };

  if (isSuccess) {
    return (
      <section
        id="boleta-resumen"
        className="px-4 py-14 md:px-8 md:py-20 hairline-b bg-[var(--bg-surface)]"
      >
        <div className="max-w-3xl mx-auto hairline-strong border-[var(--accent)] p-6 md:p-10 bg-[var(--bg-primary)]">
          <div className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[11px] font-bold px-3 py-1.5 mb-5">
            <ShieldCheck className="size-4" />
            VOTO REGISTRADO // SECRETO
          </div>
          <h2 className="font-display text-[clamp(2.5rem,7vw,5rem)] leading-[0.9] text-[var(--text-primary)]">
            GRACIAS POR
            <br />
            PARTICIPAR
          </h2>
          <p className="mt-5 text-base md:text-lg text-[var(--text-muted)] leading-relaxed">
            Tu boleta fue registrada de manera atómica y anónima. No existe ningún
            vínculo entre tu identidad y las opciones seleccionadas.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      id="boleta-resumen"
      className="px-4 py-10 md:px-8 md:py-16 hairline-b bg-[var(--bg-surface)] scroll-mt-14"
    >
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 hairline-b">
          <div>
            <p className="font-mono-tech text-[11px] text-[var(--accent)] mb-2">
              CIERRE DE BOLETA // PASO FINAL
            </p>
            <h2 className="font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.9]">
              RESUMEN Y ENVÍO
            </h2>
          </div>
          <div className="font-mono-tech text-xs px-3 py-2 hairline-strong bg-[var(--bg-primary)] self-start md:self-auto">
            PROGRESO:{' '}
            <span className="text-[var(--accent)] font-bold">
              {estadoBoleta.confirmadas}/{estadoBoleta.total_categorias}
            </span>
          </div>
        </div>

        <ul className="border-b border-[var(--border-rigid)]">
          {categorias.map((cat, idx) => {
            const { label, isDone } = getSelectionLabel(cat);
            return (
              <li
                key={cat.id}
                className="py-4 hairline-b flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono-tech text-[10px] px-2 py-0.5 shrink-0 ${
                      isDone
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-bold'
                        : 'hairline-strong text-[var(--text-muted)]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-xl leading-none truncate">
                      {cat.titulo}
                    </p>
                    <p className="font-mono-tech text-[10px] text-[var(--text-muted)] mt-1">
                      {cat.etiqueta_tipo}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-mono-tech text-xs flex items-center gap-1.5 ${
                      isDone ? 'text-[var(--accent)] font-bold' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {isDone && <Check className="size-3.5" strokeWidth={3} />}
                    {label}
                  </span>
                  <button
                    type="button"
                    onClick={() => scrollToSection(`cat-${cat.id}`)}
                    className="font-mono-tech text-[10px] text-[var(--text-muted)] underline hover:text-[var(--text-primary)]"
                  >
                    {isDone ? 'CAMBIAR' : 'IR'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs text-[var(--text-muted)] max-w-md">
            <Lock className="size-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <span>
              Garantía de voto secreto: tu código se valida y se marca como usado,
              pero tus respuestas se guardan sin `votante_id` ni marca temporal.
            </span>
          </div>

          <button
            type="button"
            disabled={!canVote || !estadoBoleta.completa || isSubmitting}
            onClick={onSubmit}
            className="inline-flex items-center justify-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-8 py-4 font-mono-tech text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
          >
            <ShieldCheck className="size-4" />
            {isSubmitting
              ? 'REGISTRANDO BOLETA...'
              : 'EMITIR BOLETA DEFINITIVA'}
          </button>
        </div>

        {submitError && (
          <div className="mt-4 p-4 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
            {submitError}
          </div>
        )}
      </div>
    </section>
  );
}
