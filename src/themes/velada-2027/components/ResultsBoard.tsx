/**
 * Tablero de escrutinio y quórum en tiempo real.
 * Anima barras exclusivamente con `scaleX` y contadores fluidos mediante GSAP.
 */

import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import { RefreshCw } from 'lucide-react';
import type { ResultadoEvento } from '@core/types';
import { useRealtimeResults } from '@core/hooks';
import { animateResultBars } from '../animations/scrollChoreography';

export interface ResultsBoardProps {
  slug: string;
  eventoId: string;
  enabled: boolean;
  initialResultados?: ResultadoEvento | null;
}

export function ResultsBoard({
  slug,
  eventoId,
  enabled,
  initialResultados,
}: ResultsBoardProps) {
  const boardRef = useRef<HTMLElement | null>(null);
  const { resultados, loading, error, refresh } = useRealtimeResults(
    slug,
    eventoId,
    enabled,
    initialResultados,
  );

  useGSAP(
    () => {
      if (!resultados || !boardRef.current) return;
      animateResultBars(boardRef.current);
    },
    { dependencies: [resultados], scope: boardRef },
  );

  if (!enabled) return null;

  return (
    <section
      id="resultados-en-vivo"
      ref={boardRef}
      className="px-4 py-12 md:px-8 md:py-16 bg-[var(--bg-primary)] hairline-b"
    >
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 hairline-b">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-block size-2 bg-[var(--accent)]" aria-hidden="true" />
              <span className="font-mono-tech text-[11px] text-[var(--accent)]">
                ESCRUTINIO EN VIVO // TIEMPO REAL
              </span>
            </div>
            <h2 className="font-display text-[clamp(2.5rem,7vw,5rem)] leading-[0.9]">
              RESULTADOS
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void refresh()}
            className="self-start sm:self-auto inline-flex items-center gap-2 hairline-strong px-4 py-2.5 font-mono-tech text-[11px] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            ACTUALIZAR
          </button>
        </div>

        {error && (
          <div className="mt-6 p-4 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
            {error}
          </div>
        )}

        {resultados && (
          <div className="mt-8 space-y-10">
            {/* Quórum */}
            <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-l border-[var(--border-rigid)]">
              <div className="p-5 hairline-r hairline-b bg-[var(--bg-surface)]">
                <p className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  PARTICIPACIÓN
                </p>
                <p
                  data-result-counter
                  data-target-value={resultados.quorum.porcentaje_participacion}
                  data-decimals="1"
                  data-suffix="%"
                  className="font-display text-5xl text-[var(--accent)] leading-none mt-2"
                >
                  {resultados.quorum.porcentaje_participacion.toFixed(1)}%
                </p>
              </div>
              <div className="p-5 hairline-r hairline-b bg-[var(--bg-surface)]">
                <p className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  YA VOTARON
                </p>
                <p
                  data-result-counter
                  data-target-value={resultados.quorum.total_votaron}
                  data-decimals="0"
                  className="font-display text-5xl text-[var(--text-primary)] leading-none mt-2"
                >
                  {resultados.quorum.total_votaron}
                </p>
              </div>
              <div className="p-5 hairline-r hairline-b bg-[var(--bg-surface)]">
                <p className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  CENSO HABILITADO
                </p>
                <p className="font-display text-5xl text-[var(--text-primary)] leading-none mt-2">
                  {resultados.quorum.total_habilitados}
                </p>
              </div>
            </div>

            {/* Desglose por categoría */}
            {resultados.categorias.map((cat) => (
              <div key={cat.categoria_id} className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 hairline-b">
                  <div>
                    <p className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                      {cat.etiqueta_tipo}
                    </p>
                    <h3 className="font-display text-3xl text-[var(--text-primary)] leading-none mt-1">
                      {cat.titulo}
                    </h3>
                  </div>
                  <span className="font-mono-tech text-xs text-[var(--accent)]">
                    {cat.total_votos} VOTOS TOTALES
                  </span>
                </div>

                {cat.modo_votacion === 'oficial' ? (
                  <div className="space-y-3">
                    {cat.opciones.map((op, i) => {
                      const ratio = Math.max(0, Math.min(1, op.porcentaje / 100));
                      const isLeader = i === 0 && !op.es_voto_blanco && op.votos > 0;
                      return (
                        <div key={op.opcion_id} className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-3">
                            <span
                              className={`font-display text-xl leading-none ${
                                isLeader
                                  ? 'text-[var(--accent)]'
                                  : op.es_voto_blanco
                                    ? 'text-[var(--text-muted)]'
                                    : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {op.nombre}
                            </span>
                            <div className="flex items-baseline gap-3 shrink-0">
                              <span className="font-mono-tech text-xs text-[var(--text-muted)]">
                                {op.votos} {op.votos === 1 ? 'voto' : 'votos'}
                              </span>
                              <span
                                data-result-counter
                                data-target-value={op.porcentaje}
                                data-decimals="1"
                                data-suffix="%"
                                className="font-display text-2xl leading-none w-16 text-right"
                              >
                                {op.porcentaje.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                          <div className="h-3 w-full bg-[var(--bg-surface)] hairline-all overflow-hidden">
                            <div
                              data-result-bar
                              data-target-scale={ratio}
                              style={{
                                transform: `scaleX(${ratio})`,
                                transformOrigin: 'left center',
                              }}
                              className={`h-full w-full will-change-transform ${
                                isLeader
                                  ? 'bg-[var(--accent)]'
                                  : op.es_voto_blanco
                                    ? 'bg-[var(--text-muted)]/40'
                                    : 'bg-[var(--text-primary)]/80'
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {cat.nominaciones.length === 0 ? (
                      <p className="font-mono-tech text-xs text-[var(--text-muted)] py-4">
                        AÚN NO HAY SUGERENCIAS REGISTRADAS.
                      </p>
                    ) : (
                      cat.nominaciones.map((nom, i) => {
                        const ratio = Math.max(0, Math.min(1, nom.porcentaje / 100));
                        const isLeader = i === 0 && nom.votos > 0;
                        return (
                          <div key={nom.miembro_id} className="space-y-1.5">
                            <div className="flex items-baseline justify-between gap-3">
                              <span
                                className={`font-display text-xl leading-none ${
                                  isLeader ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {nom.nombre}
                              </span>
                              <div className="flex items-baseline gap-3 shrink-0">
                                <span className="font-mono-tech text-xs text-[var(--text-muted)]">
                                  {nom.votos} {nom.votos === 1 ? 'mención' : 'menciones'}
                                </span>
                                <span
                                  data-result-counter
                                  data-target-value={nom.porcentaje}
                                  data-decimals="1"
                                  data-suffix="%"
                                  className="font-display text-2xl leading-none w-16 text-right"
                                >
                                  {nom.porcentaje.toFixed(1)}%
                                </span>
                              </div>
                            </div>
                            <div className="h-3 w-full bg-[var(--bg-surface)] hairline-all overflow-hidden">
                              <div
                                data-result-bar
                                data-target-scale={ratio}
                                style={{
                                  transform: `scaleX(${ratio})`,
                                  transformOrigin: 'left center',
                                }}
                                className={`h-full w-full will-change-transform ${
                                  isLeader ? 'bg-[var(--accent)]' : 'bg-[var(--text-primary)]/80'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}

                    {cat.votos_blanco > 0 && (
                      <p className="font-mono-tech text-[11px] text-[var(--text-muted)] pt-2">
                        SIN SUGERENCIA: {cat.votos_blanco}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
