/**
 * Repositorio de acceso a Supabase y llamadas RPC para votantes y vistas públicas.
 * Exclusivamente en `src/core/services/`: la UI visual consume datos vía hooks o SSR.
 */

import type {
  Categoria,
  CategoriaConOpciones,
  Evento,
  MiembroElegible,
  Opcion,
  RegistroBoletaResponse,
  ResultadoEvento,
  ValidacionCodigoResponse,
  VotoEntrada,
} from '../types';
import { normalizeGaleriaFotos } from '../utils/photos';
import { getSupabasePublicClient } from './supabaseClient';

function normalizeOpcion(raw: Opcion): Opcion {
  return {
    ...raw,
    galeria_fotos: normalizeGaleriaFotos(
      (raw as Opcion & { galeria_fotos?: unknown }).galeria_fotos,
      raw.foto_url,
    ),
  };
}

function toError(err: { message?: string; code?: string; hint?: string }): Error {
  const parts = [err.message || 'Error consultando Supabase'];
  if (err.code) parts.push(`[${err.code}]`);
  if (err.hint) parts.push(`— ${err.hint}`);
  return new Error(parts.join(' '));
}

export const votingService = {
  /**
   * Lista todos los eventos activos públicos.
   */
  async getEventosActivos(): Promise<Evento[]> {
    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase
      .from('eventos')
      .select('*')
      .eq('activo', true)
      .order('created_at', { ascending: false });

    if (error) throw toError(error);
    return (data ?? []) as Evento[];
  },

  /**
   * Obtiene un evento activo por su slug.
   */
  async getEventoBySlug(slug: string): Promise<Evento | null> {
    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase
      .from('eventos')
      .select('*')
      .eq('slug', slug)
      .eq('activo', true)
      .maybeSingle();

    if (error) throw toError(error);
    return (data as Evento | null) ?? null;
  },

  /**
   * Alias legible para rutas SSR de lectura pública.
   */
  async getEventoParaLectura(slug: string): Promise<Evento | null> {
    return this.getEventoBySlug(slug);
  },

  /**
   * Obtiene todas las categorías ordenadas de un evento junto con sus opciones
   * y `galeria_fotos` normalizada.
   */
  async getCategoriasConOpciones(eventoId: string): Promise<CategoriaConOpciones[]> {
    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase
      .from('categorias')
      .select('*, opciones(*)')
      .eq('evento_id', eventoId)
      .order('orden', { ascending: true });

    if (error) throw toError(error);

    const categorias = (data ?? []) as Array<CategoriaConOpciones & { opciones?: Opcion[] }>;
    return categorias.map((cat) => ({
      ...cat,
      opciones: [...(cat.opciones ?? [])]
        .map(normalizeOpcion)
        .sort((a, b) => a.orden - b.orden),
    }));
  },

  /**
   * Obtiene el detalle público de un candidato (opción) dentro de un evento activo.
   */
  async getOpcionDetalle(
    slug: string,
    opcionId: string,
  ): Promise<{ evento: Evento; categoria: Categoria; opcion: Opcion } | null> {
    const evento = await this.getEventoBySlug(slug);
    if (!evento) return null;

    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase
      .from('opciones')
      .select('*, categorias!inner(*)')
      .eq('id', opcionId)
      .eq('categorias.evento_id', evento.id)
      .maybeSingle();

    if (error) throw toError(error);
    if (!data) return null;

    const record = data as Opcion & { categorias: Categoria };
    const { categorias: categoria, ...rawOpcion } = record;

    return {
      evento,
      categoria,
      opcion: normalizeOpcion(rawOpcion),
    };
  },

  /**
   * Valida el código de acceso (?k=) vía RPC segura.
   */
  async validarCodigo(slug: string, codigo: string): Promise<ValidacionCodigoResponse> {
    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase.rpc('validar_codigo_votante', {
      p_slug: slug,
      p_codigo: codigo,
    });

    if (error) throw toError(error);
    return data as ValidacionCodigoResponse;
  },

  /**
   * Lista miembros elegibles (es_elegible = true) vía RPC segura para encuestas consultivas.
   */
  async getElegiblesEvento(slug: string): Promise<MiembroElegible[]> {
    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase.rpc('obtener_elegibles_evento', {
      p_slug: slug,
    });

    if (error) throw toError(error);
    return (data ?? []) as MiembroElegible[];
  },

  /**
   * Envía la boleta completa de forma atómica y secreta vía RPC.
   */
  async registrarBoleta(
    codigo: string,
    votos: VotoEntrada[],
  ): Promise<RegistroBoletaResponse> {
    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase.rpc('registrar_boleta_completa', {
      p_codigo: codigo,
      p_votos_json: votos,
    });

    if (error) throw toError(error);
    return data as RegistroBoletaResponse;
  },

  /**
   * Consulta resultados públicos consolidados de un evento vía RPC.
   */
  async getResultadosPublicos(slug: string): Promise<ResultadoEvento> {
    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase.rpc('obtener_resultados_evento', {
      p_slug: slug,
      p_incluir_privados: false,
    });

    if (error) throw toError(error);
    return data as ResultadoEvento;
  },

  /**
   * Suscripción en tiempo real a nuevos votos y cambios de estado del evento.
   * Devuelve función de cleanup para desmontar el canal cleanly.
   */
  subscribeToEventUpdates(eventoId: string, onChange: () => void): () => void {
    const supabase = getSupabasePublicClient();
    const channel = supabase
      .channel(`velada-live-${eventoId}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'votos' },
        () => onChange(),
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'eventos',
          filter: `id=eq.${eventoId}`,
        },
        () => onChange(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  },
};
