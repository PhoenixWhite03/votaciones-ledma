/**
 * Retrato editorial con soporte nativo para `galeria_fotos`:
 * - muestra la foto `'principal'` (o monograma editorial si no hay foto)
 * - precarga superpuesta la foto `'hover'` y realiza crossfade con GSAP
 */

import { useEffect, useRef } from 'react';
import type { FotoGaleriaItem } from '@core/types';
import { getHoverPhoto, getMonogram, getPrincipalPhoto } from '@core/utils/photos';
import { animatePoseCrossfade } from '../animations/stageAnimations';

export interface PortraitFrameProps {
  nombre: string;
  fotoUrl?: string | null;
  galeriaFotos?: FotoGaleriaItem[] | null;
  isBlankVote?: boolean;
  isHoverActive?: boolean;
  className?: string;
  monogramClassName?: string;
  objectPositionClass?: string;
  loading?: 'eager' | 'lazy';
}

export function PortraitFrame({
  nombre,
  fotoUrl,
  galeriaFotos,
  isBlankVote = false,
  isHoverActive = false,
  className = '',
  monogramClassName = 'text-5xl md:text-7xl',
  objectPositionClass = 'object-top',
  loading = 'eager',
}: PortraitFrameProps) {
  const hoverImgRef = useRef<HTMLImageElement | null>(null);
  const principalUrl = getPrincipalPhoto(galeriaFotos, fotoUrl);
  const hoverUrl = getHoverPhoto(galeriaFotos);
  const hasHoverSwap = Boolean(principalUrl && hoverUrl && hoverUrl !== principalUrl);

  useEffect(() => {
    if (!hasHoverSwap) return;
    animatePoseCrossfade(hoverImgRef.current, isHoverActive);
  }, [hasHoverSwap, isHoverActive]);

  if (isBlankVote) {
    return (
      <div
        className={`relative overflow-hidden bg-[var(--bg-surface)] flex flex-col items-center justify-center select-none ${className}`}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-45deg, rgba(245,245,240,0.18) 0, rgba(245,245,240,0.18) 1px, transparent 1px, transparent 12px)',
          }}
          aria-hidden="true"
        />
        <span className="relative z-10 w-10 h-10 md:w-14 md:h-14 border border-[var(--border-strong)] flex items-center justify-center font-mono-tech text-xs text-[var(--text-muted)]">
          —
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[var(--bg-elevated)] select-none ${className}`}
    >
      {principalUrl ? (
        <>
          <img
            src={principalUrl}
            alt={nombre}
            loading={loading}
            className={`absolute inset-0 w-full h-full object-cover ${objectPositionClass}`}
          />
          {hasHoverSwap && hoverUrl && (
            <img
              ref={hoverImgRef}
              src={hoverUrl}
              alt={`${nombre} — pose alternativa`}
              loading="eager"
              decoding="async"
              aria-hidden="true"
              className={`absolute inset-0 w-full h-full object-cover ${objectPositionClass} opacity-0 pointer-events-none will-change-[opacity,transform]`}
            />
          )}
        </>
      ) : (
        <div className="relative w-full h-full flex items-center justify-center bg-[var(--bg-surface)]">
          <div
            className="absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
            aria-hidden="true"
          />
          <span
            className={`relative z-10 font-display text-[var(--text-primary)] tracking-tight leading-none ${monogramClassName}`}
          >
            {getMonogram(nombre)}
          </span>
        </div>
      )}
    </div>
  );
}
