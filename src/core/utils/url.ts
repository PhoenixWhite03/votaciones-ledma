/**
 * Helpers puros para lectura y limpieza de la clave ?k= en la URL del navegador.
 */

export function readAccessCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('k');
  const clean = raw?.trim().toUpperCase() ?? '';
  return clean.length > 0 ? clean : null;
}

/**
 * Elimina el parámetro `?k=` de la barra de direcciones mediante
 * `history.replaceState` para proteger la clave en capturas de pantalla.
 */
export function scrubAccessCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('k')) return;
  url.searchParams.delete('k');
  const nextSearch = url.searchParams.toString();
  const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
  window.history.replaceState(window.history.state, '', nextUrl);
}
