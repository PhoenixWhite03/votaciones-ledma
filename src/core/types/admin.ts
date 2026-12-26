/**
 * Tipos exclusivos del panel administrativo (/admin).
 */

import type {
  CategoriaConOpciones,
  Evento,
  FotoGaleriaItem,
  MiembroEvento,
  ModoVotacion,
  ResultadoEvento,
} from './domain';

export interface ImportacionMiembroInput {
  nombre: string;
  telefono: string | null;
  puede_votar?: boolean;
  es_elegible?: boolean;
}

export interface ActualizarMiembroInput {
  nombre?: string;
  telefono?: string | null;
  foto_url?: string | null;
  galeria_fotos?: FotoGaleriaItem[];
  bio_base?: string | null;
  puede_votar?: boolean;
  es_elegible?: boolean;
  whatsapp_enviado?: boolean;
}

export interface CrearEventoInput {
  slug: string;
  titulo: string;
  descripcion?: string | null;
  activo?: boolean;
  resultados_publicos?: boolean;
}

export type ActualizarEventoInput = Partial<CrearEventoInput>;

export interface CrearCategoriaInput {
  evento_id: string;
  orden: number;
  modo_votacion: ModoVotacion;
  etiqueta_tipo: string;
  titulo: string;
  descripcion?: string | null;
  funciones_detalladas?: string | null;
  permite_voto_blanco?: boolean;
  incluir_en_presentacion?: boolean;
  orden_presentacion?: number;
}

export interface OrdenPresentacionItem {
  id: string;
  orden_presentacion: number;
  incluir_en_presentacion: boolean;
}

export interface ReiniciarUrnaInput {
  ocultar_resultados?: boolean;
  reiniciar_whatsapp?: boolean;
}

export interface ReiniciarUrnaResult {
  ok: boolean;
  votos_eliminados: number;
  miembros_reiniciados: number;
  modo: 'rpc' | 'directo';
}

export interface EliminarEventoResult {
  ok: boolean;
  fotos_eliminadas: number;
}

export interface CopiarCensoResult {
  ok: boolean;
  importados: number;
  omitidos_duplicados: number;
}

export type ActualizarCategoriaInput = Partial<Omit<CrearCategoriaInput, 'evento_id'>>;

export interface CrearOpcionInput {
  categoria_id: string;
  miembro_id?: string | null;
  nombre: string;
  detalle?: string | null;
  bio_extendida?: string | null;
  propuestas?: string[] | null;
  foto_url?: string | null;
  galeria_fotos?: FotoGaleriaItem[];
  es_voto_blanco?: boolean;
  orden?: number;
}

export type ActualizarOpcionInput = Partial<Omit<CrearOpcionInput, 'categoria_id'>>;

export interface EstadoQuorumMiembro {
  id: string;
  nombre: string;
  telefono: string | null;
  codigo: string;
  puede_votar: boolean;
  es_elegible: boolean;
  whatsapp_enviado: boolean;
  ha_votado: boolean;
}

export interface AdminSession {
  authenticated: boolean;
  issuedAt: number;
  expiresAt: number;
}

export interface AdminDashboardData {
  eventos: Evento[];
  eventoActivo: Evento | null;
  miembros: MiembroEvento[];
  categorias: CategoriaConOpciones[];
  resultados: ResultadoEvento | null;
}
