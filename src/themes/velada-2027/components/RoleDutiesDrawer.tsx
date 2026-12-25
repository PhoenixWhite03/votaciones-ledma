/**
 * Drawer lateral GSAP con las funciones detalladas del cargo o encuesta.
 */

import { useCallback, useEffect, useRef } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import type { Categoria } from '@core/types';
import { animateDrawerClose, animateDrawerOpen } from '../animations/drawerAnimations';

export interface RoleDutiesDrawerProps {
  slug: string;
  categoria: Categoria | null;
  onClose: () => void;
}

export function RoleDutiesDrawer({ slug, categoria, onClose }: RoleDutiesDrawerProps) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const handleClose = useCallback(() => {
    animateDrawerClose(backdropRef.current, panelRef.current, onClose);
  }, [onClose]);

  useEffect(() => {
    if (!categoria) return;
    animateDrawerOpen(backdropRef.current, panelRef.current);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [categoria, handleClose]);

  if (!categoria) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end items-end md:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label={`Funciones de ${categoria.titulo}`}
    >
      <div
        ref={backdropRef}
        onClick={handleClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-[2px]"
      />

      <div
        ref={panelRef}
        className="relative z-10 w-full md:max-w-lg max-h-[88dvh] md:max-h-dvh bg-[var(--bg-primary)] hairline-t md:hairline-l flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 hairline-b bg-[var(--bg-surface)] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="font-mono-tech text-[10px] text-[var(--accent)]">
              {categoria.etiqueta_tipo}
            </p>
            <h3 className="font-display text-2xl text-[var(--text-primary)] leading-none mt-1">
              {categoria.titulo}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar panel"
            className="p-2 hairline-strong text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors shrink-0"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 md:p-7 space-y-5">
          {categoria.descripcion && (
            <p className="text-base text-[var(--text-primary)] leading-relaxed hairline-l border-l-2 border-[var(--accent)] pl-4">
              {categoria.descripcion}
            </p>
          )}

          <div>
            <p className="font-mono-tech text-[10px] text-[var(--accent)] mb-2.5">
              FUNCIONES Y RESPONSABILIDADES
            </p>
            <div className="text-sm md:text-base text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
              {categoria.funciones_detalladas}
            </div>
          </div>

          <a
            href={`/${slug}/cargos`}
            className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
          >
            VER GUÍA COMPLETA DE TODOS LOS CARGOS
            <ArrowUpRight className="size-3.5" />
          </a>
        </div>

        <div className="p-4 hairline-t bg-[var(--bg-surface)] shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="w-full py-3.5 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-xs font-bold hover:opacity-90 transition-opacity"
          >
            ENTENDIDO, VOLVER A LA BOLETA
          </button>
        </div>
      </div>
    </div>
  );
}
