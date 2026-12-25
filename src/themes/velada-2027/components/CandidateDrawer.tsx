/**
 * Drawer lateral GSAP con perfil extendido, propuestas y tira editorial
 * de fotos adicionales con rol `'galeria'`.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, X } from 'lucide-react';
import type { Opcion } from '@core/types';
import { getGalleryPhotos, getPrincipalPhoto } from '@core/utils/photos';
import { animateDrawerClose, animateDrawerOpen } from '../animations/drawerAnimations';

export interface CandidateDrawerProps {
  slug: string;
  categoriaTitulo: string;
  opcion: Opcion | null;
  isConfirmed: boolean;
  disabled?: boolean;
  onClose: () => void;
  onSelect: (opcion: Opcion) => void;
}

export function CandidateDrawer({
  slug,
  categoriaTitulo,
  opcion,
  isConfirmed,
  disabled = false,
  onClose,
  onSelect,
}: CandidateDrawerProps) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const handleClose = useCallback(() => {
    setLightboxUrl(null);
    animateDrawerClose(backdropRef.current, panelRef.current, onClose);
  }, [onClose]);

  useEffect(() => {
    if (!opcion) return;
    animateDrawerOpen(backdropRef.current, panelRef.current);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxUrl) {
          setLightboxUrl(null);
        } else {
          handleClose();
        }
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [opcion, handleClose, lightboxUrl]);

  if (!opcion) return null;

  const principalUrl = getPrincipalPhoto(opcion.galeria_fotos, opcion.foto_url);
  const galleryPhotos = getGalleryPhotos(opcion.galeria_fotos);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end items-end md:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label={`Perfil de ${opcion.nombre}`}
    >
      <div
        ref={backdropRef}
        onClick={handleClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-[2px]"
      />

      <div
        ref={panelRef}
        className="relative z-10 w-full md:max-w-xl max-h-[92dvh] md:max-h-dvh bg-[var(--bg-primary)] hairline-t md:hairline-t-0 md:hairline-l flex flex-col overflow-hidden"
      >
        {/* Cabecera */}
        <div className="px-5 py-4 hairline-b bg-[var(--bg-surface)] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="font-mono-tech text-[10px] text-[var(--accent)] truncate">
              PERFIL // {categoriaTitulo.toUpperCase()}
            </p>
            <h3 className="font-display text-2xl text-[var(--text-primary)] leading-none mt-1 truncate">
              {opcion.nombre}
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

        {/* Contenido scrollable */}
        <div className="flex-1 overflow-y-auto">
          {principalUrl && (
            <div className="relative aspect-[16/10] w-full hairline-b bg-[var(--bg-surface)] overflow-hidden">
              <img
                src={principalUrl}
                alt={opcion.nombre}
                className="w-full h-full object-cover object-top"
              />
            </div>
          )}

          <div className="p-5 md:p-7 space-y-6">
            {opcion.detalle && (
              <div className="hairline-l border-l-2 border-[var(--accent)] pl-4">
                <p className="font-mono-tech text-[10px] text-[var(--text-muted)] mb-1">
                  RESUMEN
                </p>
                <p className="text-base md:text-lg text-[var(--text-primary)] leading-snug">
                  {opcion.detalle}
                </p>
              </div>
            )}

            {opcion.bio_extendida && (
              <div>
                <p className="font-mono-tech text-[10px] text-[var(--accent)] mb-2">
                  BIOGRAFÍA
                </p>
                <p className="text-sm md:text-base text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                  {opcion.bio_extendida}
                </p>
              </div>
            )}

            {opcion.propuestas && opcion.propuestas.length > 0 && (
              <div>
                <p className="font-mono-tech text-[10px] text-[var(--accent)] mb-3">
                  PROPUESTAS CLAVE
                </p>
                <ul className="border-t border-[var(--border-rigid)]">
                  {opcion.propuestas.map((propuesta, i) => (
                    <li
                      key={`${opcion.id}-prop-${i}`}
                      className="py-3.5 hairline-b flex items-start gap-3.5"
                    >
                      <span className="font-display text-xl text-[var(--accent)] leading-none shrink-0 w-7">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="text-sm md:text-base text-[var(--text-primary)] leading-relaxed">
                        {propuesta}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Tira editorial de fotos adicionales (rol === 'galeria') */}
            {galleryPhotos.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="font-mono-tech text-[10px] text-[var(--accent)]">
                    GALERÍA EDITORIAL // {galleryPhotos.length} FOTOS
                  </p>
                  <span className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                    TOCA PARA AMPLIAR
                  </span>
                </div>
                <div className="roster-snap-dock gap-2.5 pb-1">
                  {galleryPhotos.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setLightboxUrl(url)}
                      className="roster-snap-item w-44 aspect-[4/3] hairline-all overflow-hidden bg-[var(--bg-surface)] hover:border-[var(--accent)] transition-colors"
                    >
                      <img
                        src={url}
                        alt={`${opcion.nombre} — galería ${idx + 1}`}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <a
              href={`/${slug}/candidato/${opcion.id}`}
              className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
            >
              ABRIR PÁGINA COMPARTIBLE DEL CANDIDATO
              <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </div>

        {/* Footer de acción */}
        <div className="p-4 hairline-t bg-[var(--bg-surface)] flex gap-2.5 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onSelect(opcion);
              handleClose();
            }}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-4 font-mono-tech text-xs font-bold transition-colors disabled:opacity-45 ${
              isConfirmed
                ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                : 'bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90'
            }`}
          >
            <Check className="size-4" strokeWidth={2.75} />
            {isConfirmed ? 'YA ELEGIDO PARA ESTE CARGO' : 'ELEGIR PARA ESTE CARGO'}
          </button>
        </div>
      </div>

      {/* Lightbox simple para fotos de galería */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/92 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Cerrar imagen"
            className="absolute top-4 right-4 p-2.5 hairline-strong bg-[var(--bg-primary)] text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <X className="size-5" />
          </button>
          <img
            src={lightboxUrl}
            alt={opcion.nombre}
            className="max-w-full max-h-[86dvh] object-contain hairline-strong"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
