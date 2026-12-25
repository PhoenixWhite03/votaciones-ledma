/**
 * Repositorio exclusivo SSR (service_role) para el panel administrativo (/admin).
 * Nunca debe importarse desde componentes de cliente ni desde `src/themes/`.
 */

import type {
  ActualizarCategoriaInput,
  ActualizarEventoInput,
  ActualizarMiembroInput,
  ActualizarOpcionInput,
  AdminDashboardData,
  Categoria,
  CategoriaConOpciones,
  CrearCategoriaInput,
  CrearEventoInput,
  CrearOpcionInput,
  Evento,
  ImportacionMiembroInput,
  MiembroEvento,
  Opcion,
  ResultadoEvento,
} from '../types';
import { normalizeGaleriaFotos, syncPrincipalFotoUrl } from '../utils/photos';
import { getSupabaseAdminClient } from './supabaseClient';

const STORAGE_BUCKET = 'candidatos-fotos';
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function normalizeMiembro(raw: MiembroEvento): MiembroEvento {
  return {
    ...raw,
    galeria_fotos: normalizeGaleriaFotos(
      (raw as MiembroEvento & { galeria_fotos?: unknown }).galeria_fotos,
      raw.foto_url,
    ),
  };
}

function normalizeOpcion(raw: Opcion): Opcion {
  return {
    ...raw,
    galeria_fotos: normalizeGaleriaFotos(
      (raw as Opcion & { galeria_fotos?: unknown }).galeria_fotos,
      raw.foto_url,
    ),
  };
}

function inferExtension(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase();
  if (fromName && /^(jpg|jpeg|png|webp|avif)$/.test(fromName)) {
    return fromName === 'jpeg' ? 'jpg' : fromName;
  }
  switch (file.type) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/avif':
      return 'avif';
    default:
      return 'jpg';
  }
}

export const adminService = {
  // ---------------------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------------------
  async listarEventos(): Promise<Evento[]> {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('eventos')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as Evento[];
  },

  async crearEvento(input: CrearEventoInput): Promise<Evento> {
    const supabase = getSupabaseAdminClient();
    const slug = input.slug
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!slug) {
      throw new Error('El slug del evento es obligatorio y debe contener letras o números.');
    }

    const { data, error } = await supabase
      .from('eventos')
      .insert({
        slug,
        titulo: input.titulo.trim(),
        descripcion: input.descripcion?.trim() || null,
        activo: input.activo ?? true,
        resultados_publicos: input.resultados_publicos ?? false,
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as Evento;
  },

  async actualizarEvento(eventoId: string, patch: ActualizarEventoInput): Promise<Evento> {
    const supabase = getSupabaseAdminClient();
    const payload: Record<string, unknown> = {};

    if (typeof patch.titulo === 'string') payload.titulo = patch.titulo.trim();
    if (patch.descripcion !== undefined) payload.descripcion = patch.descripcion?.trim() || null;
    if (typeof patch.slug === 'string') payload.slug = patch.slug.trim().toLowerCase();
    if (typeof patch.activo === 'boolean') payload.activo = patch.activo;
    if (typeof patch.resultados_publicos === 'boolean') {
      payload.resultados_publicos = patch.resultados_publicos;
    }

    const { data, error } = await supabase
      .from('eventos')
      .update(payload)
      .eq('id', eventoId)
      .select('*')
      .single();

    if (error) throw error;
    return data as Evento;
  },

  // ---------------------------------------------------------------------------
  // Miembros (censo unificado)
  // ---------------------------------------------------------------------------
  async listarMiembros(eventoId: string): Promise<MiembroEvento[]> {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('miembros_evento')
      .select('*')
      .eq('evento_id', eventoId)
      .order('nombre', { ascending: true });

    if (error) throw error;
    return ((data ?? []) as MiembroEvento[]).map(normalizeMiembro);
  },

  async importarMiembrosMasivo(
    eventoId: string,
    rows: ImportacionMiembroInput[],
  ): Promise<MiembroEvento[]> {
    if (rows.length === 0) return [];
    const supabase = getSupabaseAdminClient();

    const payload = rows
      .filter((r) => r.nombre.trim().length > 0)
      .map((r) => ({
        evento_id: eventoId,
        nombre: r.nombre.trim(),
        telefono: r.telefono?.trim() || null,
        puede_votar: r.puede_votar ?? true,
        es_elegible: r.es_elegible ?? true,
        galeria_fotos: [],
      }));

    if (payload.length === 0) return [];

    const { data, error } = await supabase
      .from('miembros_evento')
      .insert(payload)
      .select('*');

    if (error) throw error;
    return ((data ?? []) as MiembroEvento[]).map(normalizeMiembro);
  },

  async actualizarMiembro(
    miembroId: string,
    patch: ActualizarMiembroInput,
  ): Promise<MiembroEvento> {
    const supabase = getSupabaseAdminClient();
    const payload: Record<string, unknown> = {};

    if (typeof patch.nombre === 'string') payload.nombre = patch.nombre.trim();
    if (patch.telefono !== undefined) payload.telefono = patch.telefono?.trim() || null;
    if (patch.bio_base !== undefined) payload.bio_base = patch.bio_base?.trim() || null;
    if (typeof patch.puede_votar === 'boolean') payload.puede_votar = patch.puede_votar;
    if (typeof patch.es_elegible === 'boolean') payload.es_elegible = patch.es_elegible;
    if (typeof patch.whatsapp_enviado === 'boolean') {
      payload.whatsapp_enviado = patch.whatsapp_enviado;
    }

    if (patch.galeria_fotos !== undefined) {
      const normalized = normalizeGaleriaFotos(patch.galeria_fotos);
      payload.galeria_fotos = normalized;
      payload.foto_url = syncPrincipalFotoUrl(normalized);
    } else if (patch.foto_url !== undefined) {
      payload.foto_url = patch.foto_url?.trim() || null;
    }

    const { data, error } = await supabase
      .from('miembros_evento')
      .update(payload)
      .eq('id', miembroId)
      .select('*')
      .single();

    if (error) throw error;
    return normalizeMiembro(data as MiembroEvento);
  },

  async eliminarMiembro(miembroId: string): Promise<void> {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase
      .from('miembros_evento')
      .delete()
      .eq('id', miembroId);

    if (error) throw error;
  },

  // ---------------------------------------------------------------------------
  // Categorías
  // ---------------------------------------------------------------------------
  async listarCategoriasConOpciones(eventoId: string): Promise<CategoriaConOpciones[]> {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('categorias')
      .select('*, opciones(*)')
      .eq('evento_id', eventoId)
      .order('orden', { ascending: true });

    if (error) throw error;

    const categorias = (data ?? []) as Array<CategoriaConOpciones & { opciones?: Opcion[] }>;
    return categorias.map((cat) => ({
      ...cat,
      opciones: [...(cat.opciones ?? [])]
        .map(normalizeOpcion)
        .sort((a, b) => a.orden - b.orden),
    }));
  },

  async crearCategoria(input: CrearCategoriaInput): Promise<CategoriaConOpciones> {
    const supabase = getSupabaseAdminClient();
    const permiteBlanco = input.permite_voto_blanco ?? true;

    const { data, error } = await supabase
      .from('categorias')
      .insert({
        evento_id: input.evento_id,
        orden: input.orden,
        modo_votacion: input.modo_votacion,
        etiqueta_tipo: input.etiqueta_tipo.trim() || (
          input.modo_votacion === 'oficial' ? 'ELECCIÓN OFICIAL' : 'ENCUESTA CONSULTIVA'
        ),
        titulo: input.titulo.trim(),
        descripcion: input.descripcion?.trim() || null,
        funciones_detalladas: input.funciones_detalladas?.trim() || null,
        permite_voto_blanco: permiteBlanco,
      })
      .select('*')
      .single();

    if (error) throw error;
    const categoria = data as Categoria;
    let opciones: Opcion[] = [];

    if (categoria.modo_votacion === 'oficial' && permiteBlanco) {
      const { data: blankOpt, error: blankError } = await supabase
        .from('opciones')
        .insert({
          categoria_id: categoria.id,
          miembro_id: null,
          nombre: 'Voto en Blanco',
          detalle: 'Expreso abstención activa para este cargo.',
          es_voto_blanco: true,
          orden: 99,
          galeria_fotos: [],
        })
        .select('*')
        .single();

      if (blankError) throw blankError;
      opciones = [normalizeOpcion(blankOpt as Opcion)];
    }

    return { ...categoria, opciones };
  },

  async actualizarCategoria(
    categoriaId: string,
    patch: ActualizarCategoriaInput,
  ): Promise<Categoria> {
    const supabase = getSupabaseAdminClient();
    const payload: Record<string, unknown> = {};

    if (typeof patch.orden === 'number') payload.orden = patch.orden;
    if (patch.modo_votacion) payload.modo_votacion = patch.modo_votacion;
    if (typeof patch.etiqueta_tipo === 'string') payload.etiqueta_tipo = patch.etiqueta_tipo.trim();
    if (typeof patch.titulo === 'string') payload.titulo = patch.titulo.trim();
    if (patch.descripcion !== undefined) payload.descripcion = patch.descripcion?.trim() || null;
    if (patch.funciones_detalladas !== undefined) {
      payload.funciones_detalladas = patch.funciones_detalladas?.trim() || null;
    }
    if (typeof patch.permite_voto_blanco === 'boolean') {
      payload.permite_voto_blanco = patch.permite_voto_blanco;
    }

    const { data, error } = await supabase
      .from('categorias')
      .update(payload)
      .eq('id', categoriaId)
      .select('*')
      .single();

    if (error) throw error;
    const updated = data as Categoria;

    // Sincronizar opción de Voto en Blanco en categorías oficiales
    if (updated.modo_votacion === 'oficial' && typeof patch.permite_voto_blanco === 'boolean') {
      if (patch.permite_voto_blanco) {
        const { data: existing } = await supabase
          .from('opciones')
          .select('id')
          .eq('categoria_id', categoriaId)
          .eq('es_voto_blanco', true)
          .maybeSingle();

        if (!existing) {
          await supabase.from('opciones').insert({
            categoria_id: categoriaId,
            miembro_id: null,
            nombre: 'Voto en Blanco',
            detalle: 'Expreso abstención activa para este cargo.',
            es_voto_blanco: true,
            orden: 99,
            galeria_fotos: [],
          });
        }
      } else {
        await supabase
          .from('opciones')
          .delete()
          .eq('categoria_id', categoriaId)
          .eq('es_voto_blanco', true);
      }
    }

    return updated;
  },

  async eliminarCategoria(categoriaId: string): Promise<void> {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase
      .from('categorias')
      .delete()
      .eq('id', categoriaId);

    if (error) throw error;
  },

  // ---------------------------------------------------------------------------
  // Opciones / Candidatos
  // ---------------------------------------------------------------------------
  async crearOpcion(input: CrearOpcionInput): Promise<Opcion> {
    const supabase = getSupabaseAdminClient();
    let galeria = normalizeGaleriaFotos(input.galeria_fotos, input.foto_url);
    let nombre = input.nombre.trim();
    let bioExtendida = input.bio_extendida?.trim() || null;

    if (input.miembro_id && !input.es_voto_blanco) {
      const { data: miembro } = await supabase
        .from('miembros_evento')
        .select('nombre, foto_url, galeria_fotos, bio_base')
        .eq('id', input.miembro_id)
        .maybeSingle();

      if (miembro) {
        if (!nombre) nombre = miembro.nombre;
        if (!bioExtendida && miembro.bio_base) bioExtendida = miembro.bio_base;
        if (galeria.length === 0) {
          galeria = normalizeGaleriaFotos(
            (miembro as { galeria_fotos?: unknown }).galeria_fotos,
            miembro.foto_url,
          );
        }
      }
    }

    const fotoUrl = syncPrincipalFotoUrl(galeria);

    const { data, error } = await supabase
      .from('opciones')
      .insert({
        categoria_id: input.categoria_id,
        miembro_id: input.es_voto_blanco ? null : (input.miembro_id || null),
        nombre,
        detalle: input.detalle?.trim() || null,
        bio_extendida: bioExtendida,
        propuestas: input.propuestas && input.propuestas.length > 0
          ? input.propuestas.map((p) => p.trim()).filter(Boolean)
          : null,
        foto_url: fotoUrl,
        galeria_fotos: galeria,
        es_voto_blanco: input.es_voto_blanco ?? false,
        orden: input.orden ?? (input.es_voto_blanco ? 99 : 1),
      })
      .select('*')
      .single();

    if (error) throw error;
    return normalizeOpcion(data as Opcion);
  },

  async actualizarOpcion(opcionId: string, patch: ActualizarOpcionInput): Promise<Opcion> {
    const supabase = getSupabaseAdminClient();
    const payload: Record<string, unknown> = {};

    if (typeof patch.nombre === 'string') payload.nombre = patch.nombre.trim();
    if (patch.detalle !== undefined) payload.detalle = patch.detalle?.trim() || null;
    if (patch.bio_extendida !== undefined) {
      payload.bio_extendida = patch.bio_extendida?.trim() || null;
    }
    if (patch.propuestas !== undefined) {
      payload.propuestas = patch.propuestas && patch.propuestas.length > 0
        ? patch.propuestas.map((p) => p.trim()).filter(Boolean)
        : null;
    }
    if (typeof patch.orden === 'number') payload.orden = patch.orden;

    if (patch.galeria_fotos !== undefined) {
      const normalized = normalizeGaleriaFotos(patch.galeria_fotos);
      payload.galeria_fotos = normalized;
      payload.foto_url = syncPrincipalFotoUrl(normalized);
    } else if (patch.foto_url !== undefined) {
      payload.foto_url = patch.foto_url?.trim() || null;
    }

    const { data, error } = await supabase
      .from('opciones')
      .update(payload)
      .eq('id', opcionId)
      .select('*')
      .single();

    if (error) throw error;
    return normalizeOpcion(data as Opcion);
  },

  async eliminarOpcion(opcionId: string): Promise<void> {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase
      .from('opciones')
      .delete()
      .eq('id', opcionId);

    if (error) throw error;
  },

  // ---------------------------------------------------------------------------
  // Storage (`candidatos-fotos`)
  // ---------------------------------------------------------------------------
  async subirFotoCandidato(file: File, folder = 'general'): Promise<string> {
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      throw new Error('Formato de imagen no permitido. Usa JPG, PNG, WebP o AVIF.');
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error('La imagen supera el límite máximo de 5 MB.');
    }

    const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const ext = inferExtension(file);
    const filename = `${safeFolder}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filename, bytes, {
        contentType: file.type,
        cacheControl: '3600',
        upsert: false,
      });

    if (error) throw error;

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filename);
    return data.publicUrl;
  },

  async eliminarFotoStorage(publicUrl: string): Promise<boolean> {
    const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
    const idx = publicUrl.indexOf(marker);
    if (idx === -1) return false;

    const path = decodeURIComponent(publicUrl.slice(idx + marker.length).split('?')[0]);
    if (!path) return false;

    const supabase = getSupabaseAdminClient();
    const cleanUrl = publicUrl.trim();

    // Evitar borrar archivos físicos todavía referenciados por otro miembro u opción
    const [mUrl, mGal, oUrl, oGal] = await Promise.all([
      supabase
        .from('miembros_evento')
        .select('id', { count: 'exact', head: true })
        .eq('foto_url', cleanUrl),
      supabase
        .from('miembros_evento')
        .select('id', { count: 'exact', head: true })
        .contains('galeria_fotos', [{ url: cleanUrl }]),
      supabase
        .from('opciones')
        .select('id', { count: 'exact', head: true })
        .eq('foto_url', cleanUrl),
      supabase
        .from('opciones')
        .select('id', { count: 'exact', head: true })
        .contains('galeria_fotos', [{ url: cleanUrl }]),
    ]);

    const refError = mUrl.error || mGal.error || oUrl.error || oGal.error;
    if (refError) throw refError;

    const totalRefs =
      (mUrl.count ?? 0) + (mGal.count ?? 0) + (oUrl.count ?? 0) + (oGal.count ?? 0);
    if (totalRefs > 0) {
      return false;
    }

    const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([path]);
    if (error) throw error;
    return true;
  },

  // ---------------------------------------------------------------------------
  // Dashboard y Escrutinio
  // ---------------------------------------------------------------------------
  async getResultadosAdmin(slug: string): Promise<ResultadoEvento> {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.rpc('obtener_resultados_evento', {
      p_slug: slug,
      p_incluir_privados: true,
    });

    if (error) throw error;
    return data as ResultadoEvento;
  },

  async getDashboardData(eventoId?: string | null): Promise<AdminDashboardData> {
    const eventos = await this.listarEventos();
    const eventoActivo = eventoId
      ? eventos.find((e) => e.id === eventoId) ?? eventos[0] ?? null
      : eventos[0] ?? null;

    if (!eventoActivo) {
      return {
        eventos: [],
        eventoActivo: null,
        miembros: [],
        categorias: [],
        resultados: null,
      };
    }

    const [miembros, categorias, resultados] = await Promise.all([
      this.listarMiembros(eventoActivo.id),
      this.listarCategoriasConOpciones(eventoActivo.id),
      this.getResultadosAdmin(eventoActivo.slug).catch(() => null),
    ]);

    return {
      eventos,
      eventoActivo,
      miembros,
      categorias,
      resultados,
    };
  },
};
