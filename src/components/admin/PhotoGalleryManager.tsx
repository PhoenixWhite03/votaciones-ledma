/**
 * Gestor visual reutilizable de `galeria_fotos` JSONB para miembros y candidatos.
 * Permite subir múltiples imágenes a Supabase Storage (`candidatos-fotos`),
 * asignar rol (`Principal`, `Hover` o `Galería`) y eliminar imágenes.
 */

import { useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload, X } from 'lucide-react';
import type { FotoGaleriaItem, RolFoto } from '@core/types';
import { adminApiClient } from '@core/services/adminApiClient';
import { assignPhotoRole, syncPrincipalFotoUrl } from '@core/utils/photos';

export interface PhotoGalleryManagerProps {
  title: string;
  folder: string;
  initialPhotos: FotoGaleriaItem[];
  onSave: (photos: FotoGaleriaItem[], principalUrl: string | null) => Promise<void>;
  onClose: () => void;
}

const ROLE_OPTIONS: Array<{ rol: RolFoto; label: string }> = [
  { rol: 'principal', label: 'PRINCIPAL' },
  { rol: 'hover', label: 'HOVER' },
  { rol: 'galeria', label: 'GALERÍA' },
];

export function PhotoGalleryManager({
  title,
  folder,
  initialPhotos,
  onSave,
  onClose,
}: PhotoGalleryManagerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [photos, setPhotos] = useState<FotoGaleriaItem[]>(initialPhotos);
  const [removedUrls, setRemovedUrls] = useState<string[]>([]);
  const [uploadedThisSession, setUploadedThisSession] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError(null);

    try {
      const files = Array.from(fileList);
      const uploadedUrls: string[] = [];

      for (const file of files) {
        const url = await adminApiClient.uploadPhoto(file, folder);
        uploadedUrls.push(url);
      }

      setUploadedThisSession((prev) => [...prev, ...uploadedUrls]);

      setPhotos((prev) => {
        const next = [...prev];
        let hasPrincipal = next.some((p) => p.rol === 'principal');
        let hasHover = next.some((p) => p.rol === 'hover');

        for (const url of uploadedUrls) {
          let rol: RolFoto = 'galeria';
          if (!hasPrincipal) {
            rol = 'principal';
            hasPrincipal = true;
          } else if (!hasHover) {
            rol = 'hover';
            hasHover = true;
          }
          next.push({ url, rol });
        }
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error al subir una o más imágenes.',
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRoleChange = (url: string, rol: RolFoto) => {
    setPhotos((prev) => assignPhotoRole(prev, url, rol));
  };

  const handleRemove = (url: string) => {
    setRemovedUrls((prev) => (prev.includes(url) ? prev : [...prev, url]));
    setPhotos((prev) => {
      const filtered = prev.filter((item) => item.url !== url);
      if (filtered.length > 0 && !filtered.some((item) => item.rol === 'principal')) {
        filtered[0] = { ...filtered[0], rol: 'principal' };
      }
      return filtered;
    });
  };

  const handleCancel = async () => {
    const initialSet = new Set(initialPhotos.map((p) => p.url));
    const orphans = uploadedThisSession.filter((url) => !initialSet.has(url));
    if (orphans.length > 0) {
      await Promise.allSettled(orphans.map((url) => adminApiClient.deletePhoto(url)));
    }
    onClose();
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const principalUrl = syncPrincipalFotoUrl(photos);
      await onSave(photos, principalUrl);

      const currentSet = new Set(photos.map((p) => p.url));
      const urlsToDelete = removedUrls.filter((url) => !currentSet.has(url));
      if (urlsToDelete.length > 0) {
        await Promise.allSettled(
          urlsToDelete.map((url) => adminApiClient.deletePhoto(url)),
        );
      }

      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar la galería de fotos.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Gestor de fotos de ${title}`}
    >
      <div className="w-full max-w-3xl max-h-[90dvh] bg-[var(--bg-primary)] hairline-strong flex flex-col overflow-hidden">
        {/* Cabecera */}
        <div className="px-5 py-4 hairline-b bg-[var(--bg-surface)] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono-tech text-[10px] text-[var(--accent)]">
              GALERÍA JSONB // STORAGE: CANDIDATOS-FOTOS
            </p>
            <h3 className="font-display text-2xl leading-none mt-1 truncate">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={saving || uploading}
            onClick={() => void handleCancel()}
            className="p-2 hairline-strong text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-45"
            aria-label="Cerrar gestor de fotos"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hairline-all bg-[var(--bg-surface)]">
            <div className="text-xs text-[var(--text-muted)] leading-relaxed">
              Sube varias fotos y asigna su rol: <strong className="text-[var(--text-primary)]">Principal</strong> (se sincroniza en `foto_url`), <strong className="text-[var(--text-primary)]">Hover</strong> (segunda pose con GSAP) o <strong className="text-[var(--text-primary)]">Galería</strong> (tira editorial en la ficha).
            </div>
            <div className="shrink-0">
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple
                onChange={(e) => void handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-3 font-mono-tech text-[11px] font-bold hover:opacity-90 disabled:opacity-50"
              >
                {uploading ? <Upload className="size-3.5 animate-pulse" /> : <ImagePlus className="size-3.5" />}
                {uploading ? 'SUBIENDO...' : 'SUBIR FOTOS'}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
              {error}
            </div>
          )}

          {photos.length === 0 ? (
            <div className="p-10 hairline-all border-dashed text-center font-mono-tech text-xs text-[var(--text-muted)]">
              SIN FOTOS CARGADAS. SE USARÁ MONOGRAMA AUTOMÁTICO.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-[var(--border-rigid)]">
              {photos.map((item) => (
                <div
                  key={item.url}
                  className="hairline-r hairline-b bg-[var(--bg-surface)] flex flex-col"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[var(--bg-elevated)]">
                    <img
                      src={item.url}
                      alt={item.rol}
                      className="w-full h-full object-cover object-top"
                    />
                    <span
                      className={`absolute top-2 left-2 font-mono-tech text-[9px] px-1.5 py-0.5 font-bold ${
                        item.rol === 'principal'
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : item.rol === 'hover'
                            ? 'bg-[var(--accent-alt)] text-white'
                            : 'bg-[var(--bg-primary)]/90 text-[var(--text-primary)]'
                      }`}
                    >
                      {item.rol.toUpperCase()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.url)}
                      aria-label="Eliminar foto"
                      className="absolute top-2 right-2 p-1.5 bg-[var(--bg-primary)]/90 text-[var(--text-muted)] hover:text-[var(--accent-alt)]"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 hairline-t">
                    {ROLE_OPTIONS.map((opt) => {
                      const active = item.rol === opt.rol;
                      return (
                        <button
                          key={opt.rol}
                          type="button"
                          onClick={() => handleRoleChange(item.url, opt.rol)}
                          className={`py-2 font-mono-tech text-[9px] hairline-r last:border-r-0 transition-colors ${
                            active
                              ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-bold'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 hairline-t bg-[var(--bg-surface)] flex items-center justify-between gap-3">
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
            {photos.length} {photos.length === 1 ? 'IMAGEN' : 'IMÁGENES'}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving || uploading}
              onClick={() => void handleCancel()}
              className="px-4 py-2.5 hairline-strong font-mono-tech text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              CANCELAR
            </button>
            <button
              type="button"
              disabled={saving || uploading}
              onClick={() => void handleSave()}
              className="px-6 py-2.5 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[11px] font-bold hover:opacity-90 disabled:opacity-45"
            >
              {saving ? 'GUARDANDO...' : 'GUARDAR GALERÍA'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
