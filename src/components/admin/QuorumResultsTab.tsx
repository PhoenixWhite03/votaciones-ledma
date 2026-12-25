/**
 * Pestaña 03: Quórum de participación (respetando voto secreto),
 * escrutinio oficial y ranking consultivo, refresco y exportación CSV.
 */

import { Download, RefreshCw } from 'lucide-react';
import type { Evento, MiembroEvento, ResultadoEvento } from '@core/types';
import { downloadCsvFile, exportResultsToCsv } from '@core/utils/csv';

export interface QuorumResultsTabProps {
  evento: Evento;
  miembros: MiembroEvento[];
  resultados: ResultadoEvento | null;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
}

export function QuorumResultsTab({
  evento,
  miembros,
  resultados,
  refreshing,
  onRefresh,
}: QuorumResultsTabProps) {
  const habilitados = miembros.filter((m) => m.puede_votar);
  const votaron = habilitados.filter((m) => m.ha_votado);
  const pct =
    habilitados.length > 0
      ? ((votaron.length / habilitados.length) * 100).toFixed(1)
      : '0.0';

  const handleExportCsv = () => {
    if (!resultados) return;
    const csv = exportResultsToCsv(resultados);
    downloadCsvFile(`resultados-${evento.slug}.csv`, csv);
  };

  return (
    <div className="space-y-8">
      {/* KPIs y acciones */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="font-mono-tech text-[10px] text-[var(--accent)]">
            QUÓRUM EN VIVO // VOTO SECRETO GARANTIZADO
          </p>
          <h2 className="font-display text-3xl md:text-4xl leading-none mt-1">
            {votaron.length} DE {habilitados.length} YA VOTARON ({pct}%)
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex items-center gap-2 hairline-strong px-4 py-2.5 font-mono-tech text-[11px] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            ACTUALIZAR
          </button>
          <button
            type="button"
            disabled={!resultados}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2.5 font-mono-tech text-[11px] font-bold hover:opacity-90 disabled:opacity-40"
          >
            <Download className="size-3.5" />
            EXPORTAR CSV
          </button>
        </div>
      </div>

      {/* Resultados por categoría */}
      {resultados ? (
        <div className="space-y-6">
          {resultados.categorias.map((cat) => (
            <div key={cat.categoria_id} className="hairline-strong bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 hairline-b">
                <div>
                  <p className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    {cat.etiqueta_tipo}
                  </p>
                  <h3 className="font-display text-2xl leading-none mt-1">
                    {cat.titulo}
                  </h3>
                </div>
                <span className="font-mono-tech text-xs text-[var(--accent)]">
                  {cat.total_votos} VOTOS · {cat.votos_blanco} BLANCO / SIN SUG.
                </span>
              </div>

              {cat.modo_votacion === 'oficial' ? (
                <div className="space-y-3">
                  {cat.opciones.map((op) => {
                    const widthRatio = Math.max(0, Math.min(1, op.porcentaje / 100));
                    return (
                      <div key={op.opcion_id} className="space-y-1">
                        <div className="flex justify-between gap-2 text-sm">
                          <span className="font-medium">{op.nombre}</span>
                          <span className="font-mono-tech text-xs text-[var(--accent)]">
                            {op.votos} ({op.porcentaje.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full bg-[var(--bg-primary)] hairline-all overflow-hidden">
                          <div
                            style={{
                              transform: `scaleX(${widthRatio})`,
                              transformOrigin: 'left center',
                            }}
                            className={`h-full w-full ${
                              op.es_voto_blanco
                                ? 'bg-[var(--text-muted)]/45'
                                : 'bg-[var(--accent)]'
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
                    <p className="font-mono-tech text-xs text-[var(--text-muted)]">
                      SIN SUGERENCIAS REGISTRADAS AÚN.
                    </p>
                  ) : (
                    cat.nominaciones.map((nom) => {
                      const widthRatio = Math.max(0, Math.min(1, nom.porcentaje / 100));
                      return (
                        <div key={nom.miembro_id} className="space-y-1">
                          <div className="flex justify-between gap-2 text-sm">
                            <span className="font-medium">{nom.nombre}</span>
                            <span className="font-mono-tech text-xs text-[var(--accent)]">
                              {nom.votos} ({nom.porcentaje.toFixed(1)}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full bg-[var(--bg-primary)] hairline-all overflow-hidden">
                            <div
                              style={{
                                transform: `scaleX(${widthRatio})`,
                                transformOrigin: 'left center',
                              }}
                              className="h-full w-full bg-[var(--accent)]"
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="p-6 hairline-all font-mono-tech text-xs text-[var(--text-muted)]">
          NO HAY DATOS DE RESULTADOS DISPONIBLES TODAVÍA.
        </div>
      )}

      {/* Lista de participación (nunca muestra por quién votó) */}
      <div className="space-y-3">
        <h3 className="font-display text-2xl leading-none">
          CONTROL DE PARTICIPACIÓN
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-[var(--border-rigid)]">
          {habilitados.map((m) => (
            <div
              key={m.id}
              className="p-3.5 hairline-r hairline-b bg-[var(--bg-surface)] flex items-center justify-between gap-2"
            >
              <span className="text-sm truncate">{m.nombre}</span>
              <span
                className={`px-2 py-0.5 font-mono-tech text-[9px] font-bold shrink-0 ${
                  m.ha_votado
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'hairline-all text-[var(--text-muted)]'
                }`}
              >
                {m.ha_votado ? 'YA VOTÓ' : 'PENDIENTE'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
