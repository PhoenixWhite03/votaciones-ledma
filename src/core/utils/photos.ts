/**
 * Utilidades puras para manejo de galería flexible JSONB (`galeria_fotos`)
 * y sincronización con `foto_url`.
 */

import type { FotoGaleriaItem, RolFoto } from '../types';

const VALID_ROLES = new Set<RolFoto>(['principal', 'hover', 'galeria']);

/**
 * Normaliza el campo JSONB proveniente de Supabase y garantiza que si existe
 * `fallbackFotoUrl` sin estar en el arreglo, se incorpore como `'principal'`.
 */
export function normalizeGaleriaFotos(
  raw: unknown,
  fallbackFotoUrl?: string | null,
): FotoGaleriaItem[] {
  const result: FotoGaleriaItem[] = [];
  const seen = new Set<string>();

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const url = typeof (item as { url?: unknown }).url === 'string'
        ? (item as { url: string }).url.trim()
        : '';
      const rawRol = (item as { rol?: unknown }).rol;
      const rol: RolFoto =
        typeof rawRol === 'string' && VALID_ROLES.has(rawRol as RolFoto)
          ? (rawRol as RolFoto)
          : 'galeria';

      if (!url || seen.has(url)) continue;
      seen.add(url);
      result.push({ url, rol });
    }
  }

  const fallback = fallbackFotoUrl?.trim();
  if (fallback && !seen.has(fallback)) {
    const hasPrincipal = result.some((item) => item.rol === 'principal');
    result.unshift({ url: fallback, rol: hasPrincipal ? 'galeria' : 'principal' });
  }

  return result;
}

/**
 * Obtiene la foto principal (o primera disponible / `fallbackFotoUrl`).
 */
export function getPrincipalPhoto(
  galeria: FotoGaleriaItem[] | null | undefined,
  fallbackFotoUrl?: string | null,
): string | null {
  if (Array.isArray(galeria) && galeria.length > 0) {
    const principal = galeria.find((item) => item.rol === 'principal');
    if (principal?.url) return principal.url;
    if (galeria[0]?.url) return galeria[0].url;
  }
  return fallbackFotoUrl?.trim() || null;
}

/**
 * Obtiene la foto asignada al rol `'hover'` para la transición de pose.
 */
export function getHoverPhoto(
  galeria: FotoGaleriaItem[] | null | undefined,
): string | null {
  if (!Array.isArray(galeria)) return null;
  const hover = galeria.find((item) => item.rol === 'hover');
  return hover?.url || null;
}

/**
 * Obtiene únicamente las fotos editoriales adicionales (`rol === 'galeria'`).
 */
export function getGalleryPhotos(
  galeria: FotoGaleriaItem[] | null | undefined,
): string[] {
  if (!Array.isArray(galeria)) return [];
  return galeria
    .filter((item) => item.rol === 'galeria' && Boolean(item.url))
    .map((item) => item.url);
}

/**
 * Asigna un rol a una imagen dentro de la galería.
 * Garantiza máximo una `'principal'` y una `'hover'`, degradando la anterior
 * del mismo rol a `'galeria'`.
 */
export function assignPhotoRole(
  galeria: FotoGaleriaItem[],
  targetUrl: string,
  newRole: RolFoto,
): FotoGaleriaItem[] {
  return galeria.map((item) => {
    if (item.url === targetUrl) {
      return { ...item, rol: newRole };
    }
    if ((newRole === 'principal' || newRole === 'hover') && item.rol === newRole) {
      return { ...item, rol: 'galeria' };
    }
    return item;
  });
}

/**
 * Devuelve la URL que debe persistirse en `foto_url` para mantener compatibilidad
 * con las RPCs existentes.
 */
export function syncPrincipalFotoUrl(galeria: FotoGaleriaItem[]): string | null {
  if (galeria.length === 0) return null;
  const principal = galeria.find((item) => item.rol === 'principal');
  return principal?.url ?? galeria[0]?.url ?? null;
}

/**
 * Genera monograma editorial de 2 iniciales en mayúsculas.
 */
export function getMonogram(nombre: string): string {
  const parts = nombre
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
