/**
 * Lógica pura para resolver desenlaces de cada categoría en el Modo Presentación
 * (ganador único, empate técnico, victoria del voto en blanco o sin votos)
 * y seleccionar la foto de celebración.
 */

import type { PresentacionCandidato, PresentacionCategoria } from '../types';
import { getHoverPhoto, getPrincipalPhoto } from './photos';

export type TipoResultadoCeremonia =
  | 'sin_votos'
  | 'voto_blanco'
  | 'empate'
  | 'ganador_unico';

export interface DesenlaceCeremonia {
  tipo: TipoResultadoCeremonia;
  ganadores: PresentacionCandidato[];
  maxVotos: number;
  incluyeVotoBlancoEnEmpate: boolean;
}

/**
 * Evalúa el máximo real sobre TODAS las filas de `categoria.resultados`
 * (incluyendo `es_voto_blanco`) para detectar empates o victorias del voto en blanco.
 */
export function resolveCategoryOutcome(
  categoria: PresentacionCategoria,
): DesenlaceCeremonia {
  const rows = categoria.resultados;
  if (rows.length === 0 || categoria.total_votos === 0) {
    return {
      tipo: 'sin_votos',
      ganadores: [],
      maxVotos: 0,
      incluyeVotoBlancoEnEmpate: false,
    };
  }

  const maxVotos = rows.reduce((max, item) => Math.max(max, item.votos), 0);
  if (maxVotos <= 0) {
    return {
      tipo: 'sin_votos',
      ganadores: [],
      maxVotos: 0,
      incluyeVotoBlancoEnEmpate: false,
    };
  }

  const ganadores = rows.filter((item) => item.votos === maxVotos);

  if (ganadores.length === 1) {
    if (ganadores[0].es_voto_blanco) {
      return {
        tipo: 'voto_blanco',
        ganadores,
        maxVotos,
        incluyeVotoBlancoEnEmpate: false,
      };
    }
    return {
      tipo: 'ganador_unico',
      ganadores,
      maxVotos,
      incluyeVotoBlancoEnEmpate: false,
    };
  }

  return {
    tipo: 'empate',
    ganadores,
    maxVotos,
    incluyeVotoBlancoEnEmpate: ganadores.some((g) => g.es_voto_blanco),
  };
}

/**
 * Prioriza la foto con rol `'hover'` (pose de celebración) y cae a `'principal'` / `foto_url`.
 */
export function getCelebrationPhoto(
  candidato: Pick<PresentacionCandidato, 'foto_url' | 'galeria_fotos'>,
): string | null {
  return (
    getHoverPhoto(candidato.galeria_fotos) ??
    getPrincipalPhoto(candidato.galeria_fotos, candidato.foto_url)
  );
}
