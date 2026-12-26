/**
 * Tipos de dominio agnósticos para eventos de votación y consultas.
 * Independiente de cualquier tema visual o framework de UI.
 */

export type ModoVotacion = 'oficial' | 'encuesta_nominacion';

export type RolFoto = 'principal' | 'hover' | 'galeria';

export interface FotoGaleriaItem {
  url: string;
  rol: RolFoto;
}

export interface Evento {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string | null;
  activo: boolean;
  resultados_publicos: boolean;
  created_at: string;
  updated_at: string;
}

export interface MiembroEvento {
  id: string;
  evento_id: string;
  nombre: string;
  telefono: string | null;
  foto_url: string | null;
  galeria_fotos: FotoGaleriaItem[];
  bio_base: string | null;
  puede_votar: boolean;
  es_elegible: boolean;
  codigo: string;
  whatsapp_enviado: boolean;
  ha_votado: boolean;
  created_at: string;
}

/**
 * Proyección pública segura del censo para el autocomplete de encuestas
 * consultivas. Nunca expone teléfono, código de acceso ni estado de voto.
 */
export interface MiembroElegible {
  id: string;
  nombre: string;
  foto_url: string | null;
  bio_base: string | null;
}

export interface Categoria {
  id: string;
  evento_id: string;
  orden: number;
  modo_votacion: ModoVotacion;
  etiqueta_tipo: string;
  titulo: string;
  descripcion: string | null;
  funciones_detalladas: string | null;
  permite_voto_blanco: boolean;
  incluir_en_presentacion: boolean;
  orden_presentacion: number;
  created_at: string;
}

export interface Opcion {
  id: string;
  categoria_id: string;
  miembro_id: string | null;
  nombre: string;
  detalle: string | null;
  bio_extendida: string | null;
  propuestas: string[] | null;
  foto_url: string | null;
  galeria_fotos: FotoGaleriaItem[];
  es_voto_blanco: boolean;
  orden: number;
  created_at: string;
}

export interface CategoriaConOpciones extends Categoria {
  opciones: Opcion[];
}

export interface VotoEntrada {
  categoria_id: string;
  opcion_id: string | null;
  miembro_sugerido_id: string | null;
}

export interface ResultadoOpcion {
  opcion_id: string;
  miembro_id: string | null;
  nombre: string;
  foto_url: string | null;
  es_voto_blanco: boolean;
  votos: number;
  porcentaje: number;
}

export interface ResultadoNominacion {
  miembro_id: string;
  nombre: string;
  foto_url: string | null;
  votos: number;
  porcentaje: number;
}

export interface ResumenQuorum {
  total_habilitados: number;
  total_votaron: number;
  porcentaje_participacion: number;
}

export interface ResultadoCategoria {
  categoria_id: string;
  orden: number;
  modo_votacion: ModoVotacion;
  etiqueta_tipo: string;
  titulo: string;
  total_votos: number;
  votos_blanco: number;
  opciones: ResultadoOpcion[];
  nominaciones: ResultadoNominacion[];
}

export interface ResultadoEvento {
  evento: Pick<Evento, 'id' | 'slug' | 'titulo' | 'activo' | 'resultados_publicos'>;
  quorum: ResumenQuorum;
  categorias: ResultadoCategoria[];
}

export interface PresentacionCandidato {
  id: string;
  miembro_id: string | null;
  nombre: string;
  detalle: string | null;
  foto_url: string | null;
  galeria_fotos: FotoGaleriaItem[];
  es_voto_blanco: boolean;
  orden: number;
  votos: number;
  porcentaje: number;
}

export interface PresentacionCategoria {
  categoria_id: string;
  orden: number;
  orden_presentacion: number;
  incluir_en_presentacion: boolean;
  modo_votacion: ModoVotacion;
  etiqueta_tipo: string;
  titulo: string;
  descripcion: string | null;
  total_votos: number;
  votos_blanco: number;
  postulados_escena: PresentacionCandidato[];
  resultados: PresentacionCandidato[];
}

export interface PresentacionData {
  evento: Pick<
    Evento,
    'id' | 'slug' | 'titulo' | 'descripcion' | 'activo' | 'resultados_publicos'
  >;
  quorum: ResumenQuorum;
  categorias: PresentacionCategoria[];
  generated_at: string;
}
