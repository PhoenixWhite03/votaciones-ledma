/**
 * Helpers puros para importación masiva del censo y exportación CSV del escrutinio.
 */

import type { ImportacionMiembroInput, ResultadoEvento } from '../types';

/**
 * Parsea un bloque pegado de líneas `Nombre, Telefono` (acepta `,`, `;` o tabulador).
 * Ignora líneas vacías y una cabecera opcional `nombre,telefono`.
 */
export function parseBulkMembers(rawText: string): ImportacionMiembroInput[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parsed: ImportacionMiembroInput[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const separator = line.includes('\t')
      ? '\t'
      : line.includes(';')
        ? ';'
        : ',';
    const parts = line.split(separator).map((p) => p.trim().replace(/^["']|["']$/g, ''));
    const nombre = parts[0] ?? '';
    const telefono = parts[1] ? parts[1].replace(/[^\d+]/g, '') || null : null;

    if (!nombre) continue;

    // Saltar cabecera común si aparece en la primera línea
    if (
      i === 0 &&
      /^nombre/i.test(nombre) &&
      (!telefono || /^(tel|phone|cel|whats)/i.test(parts[1] ?? ''))
    ) {
      continue;
    }

    parsed.push({
      nombre,
      telefono,
      puede_votar: true,
      es_elegible: true,
    });
  }

  return parsed;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Convierte el escrutinio consolidado a CSV compatible con Excel (BOM UTF-8).
 */
export function exportResultsToCsv(resultado: ResultadoEvento): string {
  const rows: string[][] = [
    ['Evento', resultado.evento.titulo],
    ['Slug', resultado.evento.slug],
    ['Total Habilitados', String(resultado.quorum.total_habilitados)],
    ['Total Votaron', String(resultado.quorum.total_votaron)],
    ['Participación (%)', String(resultado.quorum.porcentaje_participacion)],
    [],
    ['Categoría', 'Tipo', 'Opción / Persona Sugerida', 'Votos', 'Porcentaje (%)', 'Nota'],
  ];

  for (const cat of resultado.categorias) {
    if (cat.modo_votacion === 'oficial') {
      for (const op of cat.opciones) {
        rows.push([
          cat.titulo,
          cat.etiqueta_tipo,
          op.nombre,
          String(op.votos),
          String(op.porcentaje),
          op.es_voto_blanco ? 'Voto en blanco' : 'Candidato oficial',
        ]);
      }
    } else {
      for (const nom of cat.nominaciones) {
        rows.push([
          cat.titulo,
          cat.etiqueta_tipo,
          nom.nombre,
          String(nom.votos),
          String(nom.porcentaje),
          'Sugerencia consultiva',
        ]);
      }
      if (cat.votos_blanco > 0) {
        const pct = cat.total_votos > 0
          ? ((cat.votos_blanco / cat.total_votos) * 100).toFixed(2)
          : '0';
        rows.push([
          cat.titulo,
          cat.etiqueta_tipo,
          'Sin sugerencia',
          String(cat.votos_blanco),
          pct,
          'Abstención consultiva',
        ]);
      }
    }
  }

  return '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}

/**
 * Dispara la descarga de un archivo CSV en el navegador.
 */
export function downloadCsvFile(filename: string, csvContent: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
