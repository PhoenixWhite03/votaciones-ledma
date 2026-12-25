/**
 * Grilla de Roster en PC + Dock Horizontal deslizable (`snap-x`) en móvil.
 * Precarga y activa la pose `'hover'` en cada miniatura al pasar el cursor
 * o al enfocar la tarjeta.
 */

import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { Opcion } from '@core/types';
import { getHoverPhoto } from '@core/utils/photos';
import { PortraitFrame } from './PortraitFrame';

export interface RosterDockProps {
  opciones: Opcion[];
  previewId: string | null;
  confirmedId: string | null;
  onPreview: (opcionId: string) => void;
}

export function RosterDock({
  opciones,
  previewId,
  confirmedId,
  onPreview,
}: RosterDockProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const mobileItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!previewId) return;
    const node = mobileItemRefs.current[previewId];
    if (node && typeof window !== 'undefined' && window.innerWidth < 1024) {
      node.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [previewId]);

  const orderedOpciones = [
    ...opciones.filter((op) => !op.es_voto_blanco),
    ...opciones.filter((op) => op.es_voto_blanco),
  ];

  return (
    <div className="w-full">
      {/* Móvil / Tablet: Dock horizontal deslizable snap-x */}
      <div className="lg:hidden">
        <div className="flex items-center justify-between px-4 py-2 hairline-t hairline-b bg-[var(--bg-surface)]">
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
            DESLIZA PARA EXPLORAR // {orderedOpciones.length} OPCIONES
          </span>
        </div>
        <div className="roster-snap-dock gap-2.5 px-4 py-3 bg-[var(--bg-primary)] hairline-b">
          {orderedOpciones.map((op, index) => {
            const isActive = op.id === previewId;
            const isConfirmed = op.id === confirmedId;
            const isPoseActive = hoveredId === op.id || isActive;

            return (
              <button
                key={op.id}
                ref={(el) => {
                  mobileItemRefs.current[op.id] = el;
                }}
                type="button"
                onClick={() => onPreview(op.id)}
                onMouseEnter={() => setHoveredId(op.id)}
                onMouseLeave={() => setHoveredId(null)}
                onTouchStart={() => setHoveredId(op.id)}
                onTouchEnd={() => setHoveredId(null)}
                aria-pressed={isActive}
                className={`roster-snap-item relative w-[108px] text-left transition-colors focus:outline-none ${
                  isActive
                    ? 'border border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : isConfirmed
                      ? 'border border-[var(--text-primary)] bg-[var(--bg-surface)]'
                      : 'hairline-all bg-[var(--bg-surface)]'
                }`}
              >
                <div className="relative aspect-[3/4] w-full">
                  <PortraitFrame
                    nombre={op.nombre}
                    fotoUrl={op.foto_url}
                    galeriaFotos={op.galeria_fotos}
                    isBlankVote={op.es_voto_blanco}
                    isHoverActive={isPoseActive}
                    className="w-full h-full"
                    monogramClassName="text-3xl"
                  />

                  <span className="absolute top-1.5 left-1.5 font-mono-tech text-[9px] px-1 py-0.5 bg-[var(--bg-primary)]/90 text-[var(--text-muted)]">
                    {op.es_voto_blanco ? 'BL' : String(index + 1).padStart(2, '0')}
                  </span>

                  {isConfirmed && (
                    <span className="absolute top-1.5 right-1.5 bg-[var(--accent)] text-[var(--accent-ink)] px-1 py-0.5 flex items-center gap-0.5 font-mono-tech text-[9px] font-bold">
                      <Check className="size-2.5" strokeWidth={3} />
                      OK
                    </span>
                  )}
                </div>

                <div className="px-2 py-2 hairline-t">
                  <p className="font-display text-[13px] leading-tight text-[var(--text-primary)] truncate">
                    {op.nombre}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Escritorio (PC): Grilla de Roster rígida */}
      <div className="hidden lg:block h-full">
        <div className="flex items-center justify-between px-5 py-3 hairline-b bg-[var(--bg-surface)]">
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
            ROSTER OFICIAL // SELECCIONA PARA PREVISUALIZAR
          </span>
          <span className="font-mono-tech text-[10px] text-[var(--accent)]">
            {orderedOpciones.length} FICHAS
          </span>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-3 bg-[var(--bg-primary)]">
          {orderedOpciones.map((op, index) => {
            const isActive = op.id === previewId;
            const isConfirmed = op.id === confirmedId;
            const hasHoverPose = Boolean(getHoverPhoto(op.galeria_fotos));

            return (
              <button
                key={op.id}
                type="button"
                onClick={() => onPreview(op.id)}
                onMouseEnter={() => setHoveredId(op.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(op.id)}
                onBlur={() => setHoveredId(null)}
                aria-pressed={isActive}
                className={`group relative text-left hairline-r hairline-b transition-colors focus:outline-none ${
                  isActive
                    ? 'bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden">
                  <PortraitFrame
                    nombre={op.nombre}
                    fotoUrl={op.foto_url}
                    galeriaFotos={op.galeria_fotos}
                    isBlankVote={op.es_voto_blanco}
                    isHoverActive={hoveredId === op.id || isActive}
                    className="w-full h-full"
                    monogramClassName="text-4xl xl:text-5xl"
                  />

                  <span className="absolute top-2.5 left-2.5 font-mono-tech text-[10px] px-1.5 py-0.5 bg-[var(--bg-primary)]/90 text-[var(--text-muted)]">
                    {op.es_voto_blanco ? 'ABST' : String(index + 1).padStart(2, '0')}
                  </span>

                  {hasHoverPose && !op.es_voto_blanco && (
                    <span className="absolute bottom-2 left-2 font-mono-tech text-[9px] px-1.5 py-0.5 bg-[var(--bg-primary)]/85 text-[var(--accent)] opacity-0 group-hover:opacity-100 transition-opacity">
                      POSE 02
                    </span>
                  )}

                  {isConfirmed && (
                    <span className="absolute top-2.5 right-2.5 bg-[var(--accent)] text-[var(--accent-ink)] px-2 py-1 flex items-center gap-1 font-mono-tech text-[10px] font-bold">
                      <Check className="size-3" strokeWidth={3} />
                      ELEGIDO
                    </span>
                  )}
                </div>

                <div className="p-3.5 hairline-t">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`font-display text-lg leading-none ${
                        isActive ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {op.nombre}
                    </p>
                    <span
                      className={`mt-0.5 inline-block size-2 shrink-0 ${
                        isConfirmed
                          ? 'bg-[var(--accent)]'
                          : isActive
                            ? 'border border-[var(--accent)]'
                            : 'border border-[var(--border-rigid)]'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  {op.detalle && (
                    <p className="mt-1.5 text-xs text-[var(--text-muted)] line-clamp-2 leading-snug">
                      {op.detalle}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
