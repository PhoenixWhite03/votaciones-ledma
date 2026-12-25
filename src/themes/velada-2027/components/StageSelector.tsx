/**
 * Escenario Principal (Stage) para votaciones oficiales:
 * - PC: Split layout (Stage izquierda + RosterDock derecha)
 * - Móvil: Stage compacto arriba + Dock horizontal deslizable abajo
 * - Animación GSAP de cambio de candidato + pose 'hover' + sello de confirmación
 */

import { useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import { ArrowRight, Check, FileText } from 'lucide-react';
import type { CategoriaConOpciones, Opcion } from '@core/types';
import { getGalleryPhotos, getHoverPhoto } from '@core/utils/photos';
import {
  animateConfirmStamp,
  animateStageCandidateSwap,
} from '../animations/stageAnimations';
import { PortraitFrame } from './PortraitFrame';
import { RosterDock } from './RosterDock';

export interface StageSelectorProps {
  categoria: CategoriaConOpciones;
  index: number;
  previewOptionId: string | null;
  confirmedOptionId: string | null;
  disabled?: boolean;
  onPreviewOption: (opcionId: string) => void;
  onConfirmOption: (opcion: Opcion) => void;
  onOpenCandidateDrawer: (opcion: Opcion) => void;
  onOpenRoleDuties: () => void;
}

export function StageSelector({
  categoria,
  index,
  previewOptionId,
  confirmedOptionId,
  disabled = false,
  onPreviewOption,
  onConfirmOption,
  onOpenCandidateDrawer,
  onOpenRoleDuties,
}: StageSelectorProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const stampRef = useRef<HTMLSpanElement | null>(null);
  const prevIndexRef = useRef<number>(0);
  const hasMountedRef = useRef<boolean>(false);
  const [stageHovered, setStageHovered] = useState(false);

  const orderedOpciones = [
    ...categoria.opciones.filter((op) => !op.es_voto_blanco),
    ...categoria.opciones.filter((op) => op.es_voto_blanco),
  ];

  const activeIdx = Math.max(
    0,
    orderedOpciones.findIndex((op) => op.id === previewOptionId),
  );
  const activeOption = orderedOpciones[activeIdx] ?? null;

  const isConfirmedActive = Boolean(
    activeOption && confirmedOptionId && activeOption.id === confirmedOptionId,
  );
  const hasConfirmedAny = Boolean(confirmedOptionId);
  const confirmedOption =
    orderedOpciones.find((op) => op.id === confirmedOptionId) ?? null;

  const hasExtendedProfile = Boolean(
    activeOption &&
      !activeOption.es_voto_blanco &&
      (activeOption.bio_extendida ||
        (activeOption.propuestas && activeOption.propuestas.length > 0) ||
        getGalleryPhotos(activeOption.galeria_fotos).length > 0),
  );

  const hasHoverPose = Boolean(
    activeOption && !activeOption.es_voto_blanco && getHoverPhoto(activeOption.galeria_fotos),
  );

  const { contextSafe } = useGSAP(
    () => {
      if (!hasMountedRef.current) {
        hasMountedRef.current = true;
        prevIndexRef.current = activeIdx;
        return;
      }

      const direction: 1 | -1 = activeIdx >= prevIndexRef.current ? 1 : -1;
      prevIndexRef.current = activeIdx;
      animateStageCandidateSwap(stageRef.current, direction);
    },
    { dependencies: [activeOption?.id], scope: stageRef },
  );

  const handleConfirmClick = contextSafe(() => {
    if (!activeOption || disabled) return;
    animateConfirmStamp(confirmBtnRef.current, stampRef.current);
    onConfirmOption(activeOption);
  });

  const marqueeText = activeOption ? activeOption.nombre.toUpperCase() : categoria.titulo.toUpperCase();

  return (
    <section
      id={`cat-${categoria.id}`}
      data-scroll-section
      className="hairline-b bg-[var(--bg-primary)] scroll-mt-14"
    >
      {/* Encabezado de categoría */}
      <div className="px-4 py-5 md:px-8 md:py-7 hairline-b bg-[var(--bg-surface)] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-2">
            <span className="font-mono-tech text-[10px] px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-ink)] font-bold">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="font-mono-tech text-[11px] text-[var(--accent)]">
              {categoria.etiqueta_tipo}
            </span>
            {hasConfirmedAny && confirmedOption && (
              <span className="font-mono-tech text-[10px] px-2 py-0.5 border border-[var(--accent)] text-[var(--accent)] flex items-center gap-1">
                <Check className="size-3" strokeWidth={2.5} />
                ELEGIDO: {confirmedOption.nombre}
              </span>
            )}
          </div>
          <h2 className="font-display text-[clamp(2.4rem,6.5vw,4.75rem)] leading-[0.9] text-[var(--text-primary)]">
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

      {/* Split layout PC / Apilado compacto móvil */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Escenario Principal (Stage) */}
        <div
          ref={stageRef}
          onMouseEnter={() => setStageHovered(true)}
          onMouseLeave={() => setStageHovered(false)}
          className="lg:col-span-6 xl:col-span-5 relative overflow-hidden lg:hairline-r bg-[var(--bg-primary)] flex flex-col justify-between min-h-[420px] sm:min-h-[480px] lg:min-h-[600px]"
        >
          {/* Marquee gigante de fondo */}
          <div
            className="pointer-events-none absolute inset-x-0 top-12 md:top-16 overflow-hidden opacity-[0.06] select-none"
            aria-hidden="true"
          >
            <div className="stage-marquee-track font-display text-[clamp(4.5rem,14vw,9.5rem)] leading-none text-[var(--text-primary)] whitespace-nowrap">
              <span className="pr-10">{marqueeText}</span>
              <span className="pr-10">{marqueeText}</span>
              <span className="pr-10">{marqueeText}</span>
              <span className="pr-10">{marqueeText}</span>
            </div>
          </div>

          {activeOption ? (
            <>
              {/* Retrato principal con crossfade pose hover */}
              <div className="relative z-10 px-4 pt-5 md:px-8 md:pt-8 flex justify-center">
                <div
                  data-stage-portrait
                  className="relative w-full max-w-[290px] sm:max-w-[330px] lg:max-w-[370px] aspect-[3/4] hairline-strong bg-[var(--bg-surface)] overflow-hidden"
                >
                  <PortraitFrame
                    nombre={activeOption.nombre}
                    fotoUrl={activeOption.foto_url}
                    galeriaFotos={activeOption.galeria_fotos}
                    isBlankVote={activeOption.es_voto_blanco}
                    isHoverActive={stageHovered}
                    className="w-full h-full"
                    monogramClassName="text-7xl md:text-8xl"
                  />

                  <span
                    ref={stampRef}
                    className={`absolute top-3 right-3 px-2.5 py-1 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[10px] font-bold flex items-center gap-1 transition-opacity ${
                      isConfirmedActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <Check className="size-3" strokeWidth={3} />
                    ELEGIDO
                  </span>

                  {hasHoverPose && (
                    <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 bg-[var(--bg-primary)]/85 font-mono-tech text-[9px] text-[var(--text-muted)]">
                      {stageHovered ? 'POSE 02' : 'HOVER: POSE 02'}
                    </span>
                  )}
                </div>
              </div>

              {/* Meta y acciones del candidato */}
              <div
                data-stage-meta
                className="relative z-10 p-4 md:p-8 pt-5 mt-auto hairline-t bg-[var(--bg-primary)]/95"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono-tech text-[10px] text-[var(--text-muted)] mb-1">
                      {activeOption.es_voto_blanco
                        ? 'OPCIÓN DE ABSTENCIÓN'
                        : `CANDIDATO ${String(activeIdx + 1).padStart(2, '0')} // ${categoria.titulo.toUpperCase()}`}
                    </p>
                    <h3 className="font-display text-3xl sm:text-4xl lg:text-5xl leading-[0.92] text-[var(--text-primary)]">
                      {activeOption.nombre}
                    </h3>
                  </div>
                </div>

                {activeOption.detalle && (
                  <p className="mt-2.5 text-sm md:text-base text-[var(--text-muted)] leading-relaxed">
                    {activeOption.detalle}
                  </p>
                )}

                <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
                  <button
                    ref={confirmBtnRef}
                    type="button"
                    disabled={disabled}
                    onClick={handleConfirmClick}
                    className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-4 font-mono-tech text-xs font-bold transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      isConfirmedActive
                        ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                        : 'bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90'
                    }`}
                  >
                    <Check className="size-4" strokeWidth={2.75} />
                    {isConfirmedActive
                      ? 'SELECCIÓN CONFIRMADA'
                      : activeOption.es_voto_blanco
                        ? 'ELEGIR VOTO EN BLANCO'
                        : 'ELEGIR PARA ESTE CARGO'}
                  </button>

                  {hasExtendedProfile && (
                    <button
                      type="button"
                      onClick={() => onOpenCandidateDrawer(activeOption)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-4 hairline-strong font-mono-tech text-[11px] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors shrink-0"
                    >
                      VER PERFIL
                      <ArrowRight className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="p-8 text-center font-mono-tech text-xs text-[var(--text-muted)] m-auto">
              SIN OPCIONES CONFIGURADAS PARA ESTA CATEGORÍA
            </div>
          )}
        </div>

        {/* Grilla Roster (PC) / Dock Horizontal (Móvil) */}
        <div className="lg:col-span-6 xl:col-span-7 bg-[var(--bg-primary)]">
          <RosterDock
            opciones={categoria.opciones}
            previewId={activeOption?.id ?? null}
            confirmedId={confirmedOptionId}
            onPreview={onPreviewOption}
          />
        </div>
      </div>
    </section>
  );
}
