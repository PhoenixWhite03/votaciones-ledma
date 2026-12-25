/**
 * Helpers puros para armar enlaces personales de votación y mensajes de WhatsApp.
 */

export function normalizePhone(telefono: string | null | undefined): string {
  if (!telefono) return '';
  return telefono.replace(/[^\d]/g, '');
}

export function buildVotingLink(baseUrl: string, slug: string, codigo: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanSlug = encodeURIComponent(slug.trim());
  const cleanCode = encodeURIComponent(codigo.trim().toUpperCase());
  return `${cleanBase}/${cleanSlug}?k=${cleanCode}`;
}

export interface WhatsAppUrlParams {
  telefono: string | null | undefined;
  nombre: string;
  eventoTitulo: string;
  slug: string;
  codigo: string;
  baseUrl: string;
}

export function buildWhatsAppUrl(params: WhatsAppUrlParams): string {
  const phone = normalizePhone(params.telefono);
  const link = buildVotingLink(params.baseUrl, params.slug, params.codigo);
  const firstName = params.nombre.trim().split(/\s+/)[0] || params.nombre;

  const message = [
    `Hola ${firstName},`,
    `te enviamos tu pase personal y secreto para participar en *${params.eventoTitulo}*.`,
    ``,
    `Entra aquí para emitir tu voto:`,
    link,
    ``,
    `Tu código personal es: *${params.codigo.toUpperCase()}*`,
    `Por favor no compartas este enlace.`,
  ].join('\n');

  const encoded = encodeURIComponent(message);
  return phone
    ? `https://wa.me/${phone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
