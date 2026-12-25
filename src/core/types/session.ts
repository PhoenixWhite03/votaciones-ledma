/**
 * Tipos de sesión del votante, validación de clave ?k= y estado de boleta.
 */

import type { ModoVotacion } from './domain';

export type EstadoCodigoVotante =
  | 'OK'
  | 'EVENTO_INACTIVO'
  | 'EVENTO_NO_ENCONTRADO'
  | 'CODIGO_INVALIDO'
  | 'SIN_PERMISO'
  | 'YA_VOTO';

export interface VotanteSesion {
  id: string;
  nombre: string;
  foto_url: string | null;
}

export interface ValidacionCodigoResponse {
  valido: boolean;
  codigo_estado: EstadoCodigoVotante;
  mensaje: string;
  evento_id: string | null;
  miembro: VotanteSesion | null;
}

export interface RegistroBoletaResponse {
  ok: boolean;
  total_votos_registrados: number;
  mensaje: string;
}

export interface SeleccionBoleta {
  categoria_id: string;
  modo_votacion: ModoVotacion;
  opcion_id: string | null;
  miembro_sugerido_id: string | null;
  es_voto_blanco: boolean;
  confirmado: boolean;
}

export interface EstadoBoleta {
  selecciones: Record<string, SeleccionBoleta>;
  total_categorias: number;
  confirmadas: number;
  completa: boolean;
}
