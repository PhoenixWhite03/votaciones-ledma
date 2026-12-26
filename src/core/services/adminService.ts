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
  CopiarCensoResult,
  CrearCategoriaInput,
  CrearEventoInput,
  CrearOpcionInput,
  EliminarEventoResult,
  Evento,
  ImportacionMiembroInput,
  MiembroEvento,
  Opcion,
  OrdenPresentacionItem,
  PresentacionCandidato,
  PresentacionCategoria,
  PresentacionData,
  ReiniciarUrnaInput,
  ReiniciarUrnaResult,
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
      incluir_en_presentacion: cat.incluir_en_presentacion ?? true,
      orden_presentacion:
        typeof cat.orden_presentacion === 'number' ? cat.orden_presentacion : cat.orden,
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
        incluir_en_presentacion: input.incluir_en_presentacion ?? true,
        orden_presentacion: input.orden_presentacion ?? input.orden,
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
    if (typeof patch.incluir_en_presentacion === 'boolean') {
      payload.incluir_en_presentacion = patch.incluir_en_presentacion;
    }
    if (typeof patch.orden_presentacion === 'number') {
      payload.orden_presentacion = patch.orden_presentacion;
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

  async actualizarConfigPresentacion(items: OrdenPresentacionItem[]): Promise<void> {
    const supabase = getSupabaseAdminClient();
    const updates = items.map((item) =>
      supabase
        .from('categorias')
        .update({
          orden_presentacion: item.orden_presentacion,
          incluir_en_presentacion: item.incluir_en_presentacion,
        })
        .eq('id', item.id),
    );

    const results = await Promise.all(updates);
    const failed = results.find((res) => res.error);
    if (failed?.error) throw failed.error;
  },

  /**
   * Obtiene el escrutinio completo para la ceremonia privada `/admin/presentacion/[slug]`,
   * enriqueciendo `galeria_fotos` desde `opciones` y `miembros_evento` sin alterar las RPCs públicas.
   */
  async getPresentacionData(slug: string): Promise<PresentacionData | null> {
    const supabase = getSupabaseAdminClient();
    const { data: eventoRaw, error: eventoError } = await supabase
      .from('eventos')
      .select('id, slug, titulo, descripcion, activo, resultados_publicos')
      .eq('slug', slug.trim())
      .maybeSingle();

    if (eventoError) throw eventoError;
    if (!eventoRaw) return null;

    const evento = eventoRaw as Pick<
      Evento,
      'id' | 'slug' | 'titulo' | 'descripcion' | 'activo' | 'resultados_publicos'
    >;

    const [resultados, categoriasDb, miembros] = await Promise.all([
      this.getResultadosAdmin(evento.slug),
      this.listarCategoriasConOpciones(evento.id),
      this.listarMiembros(evento.id),
    ]);

    const miembrosById = new Map(miembros.map((m) => [m.id, m]));
    const resultadosByCatId = new Map(
      resultados.categorias.map((rc) => [rc.categoria_id, rc]),
    );

    const ordenadas = [...categoriasDb]
      .filter((cat) => cat.incluir_en_presentacion !== false)
      .sort((a, b) => {
        const diff = a.orden_presentacion - b.orden_presentacion;
        return diff !== 0 ? diff : a.orden - b.orden;
      });

    const categorias: PresentacionCategoria[] = ordenadas.map((cat) => {
      const resCat = resultadosByCatId.get(cat.id);
      const totalVotos = resCat?.total_votos ?? 0;
      const votosBlanco = resCat?.votos_blanco ?? 0;

      if (cat.modo_votacion === 'oficial') {
        const opcionesById = new Map(cat.opciones.map((o) => [o.id, o]));
        const statsByOpcionId = new Map(
          (resCat?.opciones ?? []).map((o) => [o.opcion_id, o]),
        );

        const enriched: PresentacionCandidato[] = cat.opciones.map((op) => {
          const stat = statsByOpcionId.get(op.id);
          const miembro = op.miembro_id ? miembrosById.get(op.miembro_id) : undefined;
          const galeria =
            op.galeria_fotos.length > 0
              ? op.galeria_fotos
              : miembro?.galeria_fotos ?? [];
          const fotoUrl = op.foto_url ?? miembro?.foto_url ?? null;

          return {
            id: op.id,
            miembro_id: op.miembro_id,
            nombre: op.nombre,
            detalle: op.detalle,
            foto_url: fotoUrl,
            galeria_fotos: normalizeGaleriaFotos(galeria, fotoUrl),
            es_voto_blanco: op.es_voto_blanco,
            orden: op.orden,
            votos: stat?.votos ?? 0,
            porcentaje: stat?.porcentaje ?? 0,
          };
        });

        // Fallback por si alguna opción existiera solo en el resultado de RPC
        for (const stat of resCat?.opciones ?? []) {
          if (!opcionesById.has(stat.opcion_id)) {
            enriched.push({
              id: stat.opcion_id,
              miembro_id: stat.miembro_id,
              nombre: stat.nombre,
              detalle: null,
              foto_url: stat.foto_url,
              galeria_fotos: normalizeGaleriaFotos([], stat.foto_url),
              es_voto_blanco: stat.es_voto_blanco,
              orden: stat.es_voto_blanco ? 99 : 50,
              votos: stat.votos,
              porcentaje: stat.porcentaje,
            });
          }
        }

        // Anti-spoiler: Paso 2 respeta estrictamente el orden original de la boleta sin Voto en Blanco
        const postuladosEscena = enriched
          .filter((item) => !item.es_voto_blanco)
          .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'));

        // Desglose y evaluación real de ganador: máximo real primero (incluyendo Voto en Blanco)
        const resultadosOrdenados = [...enriched].sort((a, b) => {
          if (b.votos !== a.votos) return b.votos - a.votos;
          if (a.es_voto_blanco !== b.es_voto_blanco) return a.es_voto_blanco ? 1 : -1;
          return a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es');
        });

        return {
          categoria_id: cat.id,
          orden: cat.orden,
          orden_presentacion: cat.orden_presentacion,
          incluir_en_presentacion: cat.incluir_en_presentacion,
          modo_votacion: cat.modo_votacion,
          etiqueta_tipo: cat.etiqueta_tipo,
          titulo: cat.titulo,
          descripcion: cat.descripcion,
          total_votos: totalVotos,
          votos_blanco: votosBlanco,
          postulados_escena: postuladosEscena,
          resultados: resultadosOrdenados,
        };
      }

      // Modo encuesta_nominacion (Opción A: Paso 2 = Top 5 en orden alfabético sin cifras)
      const nominados: PresentacionCandidato[] = (resCat?.nominaciones ?? []).map(
        (nom, idx) => {
          const miembro = miembrosById.get(nom.miembro_id);
          const fotoUrl = miembro?.foto_url ?? nom.foto_url ?? null;
          return {
            id: nom.miembro_id,
            miembro_id: nom.miembro_id,
            nombre: nom.nombre,
            detalle: miembro?.bio_base ?? null,
            foto_url: fotoUrl,
            galeria_fotos: normalizeGaleriaFotos(miembro?.galeria_fotos, fotoUrl),
            es_voto_blanco: false,
            orden: idx + 1,
            votos: nom.votos,
            porcentaje: nom.porcentaje,
          };
        },
      );

      const top5Escena = [...nominados]
        .sort((a, b) => b.votos - a.votos || a.nombre.localeCompare(b.nombre, 'es'))
        .slice(0, 5)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

      const resultadosEncuesta: PresentacionCandidato[] = [...nominados];
      if (votosBlanco > 0) {
        const pctBlanco =
          totalVotos > 0 ? Number(((votosBlanco * 100) / totalVotos).toFixed(2)) : 0;
        resultadosEncuesta.push({
          id: `${cat.id}-sin-sugerencia`,
          miembro_id: null,
          nombre: 'Sin sugerencia',
          detalle: 'Abstención consultiva',
          foto_url: null,
          galeria_fotos: [],
          es_voto_blanco: true,
          orden: 999,
          votos: votosBlanco,
          porcentaje: pctBlanco,
        });
      }

      resultadosEncuesta.sort((a, b) => {
        if (b.votos !== a.votos) return b.votos - a.votos;
        if (a.es_voto_blanco !== b.es_voto_blanco) return a.es_voto_blanco ? 1 : -1;
        return a.nombre.localeCompare(b.nombre, 'es');
      });

      return {
        categoria_id: cat.id,
        orden: cat.orden,
        orden_presentacion: cat.orden_presentacion,
        incluir_en_presentacion: cat.incluir_en_presentacion,
        modo_votacion: cat.modo_votacion,
        etiqueta_tipo: cat.etiqueta_tipo,
        titulo: cat.titulo,
        descripcion: cat.descripcion,
        total_votos: totalVotos,
        votos_blanco: votosBlanco,
        postulados_escena: top5Escena,
        resultados: resultadosEncuesta,
      };
    });

    return {
      evento,
      quorum: resultados.quorum,
      categorias,
      generated_at: new Date().toISOString(),
    };
  },

  // ---------------------------------------------------------------------------
  // Zona de Peligro: Reiniciar Urna / Eliminar Evento
  // ---------------------------------------------------------------------------
  async reiniciarUrna(
    eventoId: string,
    confirmSlug: string,
    opts?: ReiniciarUrnaInput,
  ): Promise<ReiniciarUrnaResult> {
    const supabase = getSupabaseAdminClient();
    const { data: evento, error: eventoError } = await supabase
      .from('eventos')
      .select('id, slug')
      .eq('id', eventoId)
      .maybeSingle();

    if (eventoError) throw eventoError;
    if (!evento) {
      throw new Error('El evento solicitado no existe.');
    }
    if (evento.slug !== confirmSlug.trim()) {
      throw new Error('El slug de confirmación no coincide con el evento.');
    }

    const ocultarResultados = opts?.ocultar_resultados ?? true;
    const reiniciarWhatsapp = opts?.reiniciar_whatsapp ?? false;

    // 1. Intentar vía RPC atómica `reiniciar_urna_evento`
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      'reiniciar_urna_evento',
      {
        p_evento_id: eventoId,
        p_ocultar_resultados: ocultarResultados,
        p_reiniciar_whatsapp: reiniciarWhatsapp,
      },
    );

    if (!rpcError && rpcData) {
      const payload = rpcData as {
        votos_eliminados?: number;
        miembros_reiniciados?: number;
      };
      return {
        ok: true,
        votos_eliminados: payload.votos_eliminados ?? 0,
        miembros_reiniciados: payload.miembros_reiniciados ?? 0,
        modo: 'rpc',
      };
    }

    // 2. Fallback directo con service_role si la RPC aún no ha sido creada en Supabase
    const rpcMissing =
      rpcError?.code === '42883' ||
      rpcError?.code === 'PGRST202' ||
      Boolean(rpcError?.message?.includes('reiniciar_urna_evento'));

    if (!rpcMissing && rpcError) {
      throw rpcError;
    }

    const { data: cats, error: catsError } = await supabase
      .from('categorias')
      .select('id')
      .eq('evento_id', eventoId);

    if (catsError) throw catsError;

    const catIds = (cats ?? []).map((c) => c.id as string);
    let votosEliminados = 0;

    if (catIds.length > 0) {
      const { count, error: delError } = await supabase
        .from('votos')
        .delete({ count: 'exact' })
        .in('categoria_id', catIds);

      if (delError) throw delError;
      votosEliminados = count ?? 0;
    }

    const miembroPatch: Record<string, unknown> = { ha_votado: false };
    if (reiniciarWhatsapp) {
      miembroPatch.whatsapp_enviado = false;
    }

    const { count: miembrosCount, error: updError } = await supabase
      .from('miembros_evento')
      .update(miembroPatch, { count: 'exact' })
      .eq('evento_id', eventoId);

    if (updError) throw updError;

    if (ocultarResultados) {
      const { error: evUpdError } = await supabase
        .from('eventos')
        .update({ resultados_publicos: false })
        .eq('id', eventoId);

      if (evUpdError) throw evUpdError;
    }

    return {
      ok: true,
      votos_eliminados: votosEliminados,
      miembros_reiniciados: miembrosCount ?? 0,
      modo: 'directo',
    };
  },

  async eliminarEvento(
    eventoId: string,
    confirmSlug: string,
  ): Promise<EliminarEventoResult> {
    const supabase = getSupabaseAdminClient();
    const { data: evento, error: eventoError } = await supabase
      .from('eventos')
      .select('id, slug')
      .eq('id', eventoId)
      .maybeSingle();

    if (eventoError) throw eventoError;
    if (!evento) {
      throw new Error('El evento solicitado no existe.');
    }
    if (evento.slug !== confirmSlug.trim()) {
      throw new Error('El slug de confirmación no coincide con el evento.');
    }

    // 1. Recopilar todas las URLs de fotos ANTES del DELETE CASCADE
    const [miembros, categorias] = await Promise.all([
      this.listarMiembros(eventoId),
      this.listarCategoriasConOpciones(eventoId),
    ]);

    const urls = new Set<string>();
    const collect = (fotoUrl: string | null, galeria: Array<{ url: string }>) => {
      if (fotoUrl?.trim()) urls.add(fotoUrl.trim());
      for (const item of galeria ?? []) {
        if (item?.url?.trim()) urls.add(item.url.trim());
      }
    };

    for (const m of miembros) {
      collect(m.foto_url, m.galeria_fotos);
    }
    for (const cat of categorias) {
      for (const op of cat.opciones) {
        collect(op.foto_url, op.galeria_fotos);
      }
    }

    // 2. Eliminar el evento (ON DELETE CASCADE borra censo, categorías, opciones y votos)
    const { error: delError } = await supabase
      .from('eventos')
      .delete()
      .eq('id', eventoId);

    if (delError) throw delError;

    // 3. Limpiar archivos huérfanos en Storage (respetando referencias cruzadas de otros eventos)
    const cleanupResults = await Promise.allSettled(
      Array.from(urls).map((url) => this.eliminarFotoStorage(url)),
    );
    const fotosEliminadas = cleanupResults.filter(
      (res) => res.status === 'fulfilled' && res.value === true,
    ).length;

    return {
      ok: true,
      fotos_eliminadas: fotosEliminadas,
    };
  },

  // ---------------------------------------------------------------------------
  // Reutilización de censo entre eventos
  // ---------------------------------------------------------------------------
  async copiarCensoDesdeEvento(
    origenEventoId: string,
    destinoEventoId: string,
    incluirFotos = true,
  ): Promise<CopiarCensoResult> {
    if (origenEventoId === destinoEventoId) {
      throw new Error('Selecciona un evento origen distinto al evento actual.');
    }

    const [origen, destino] = await Promise.all([
      this.listarMiembros(origenEventoId),
      this.listarMiembros(destinoEventoId),
    ]);

    if (origen.length === 0) {
      return { ok: true, importados: 0, omitidos_duplicados: 0 };
    }

    const normalizeKey = (name: string) =>
      name.trim().toLowerCase().replace(/\s+/g, ' ');
    const existingNames = new Set(destino.map((m) => normalizeKey(m.nombre)));

    const payload = [];
    let omitidos = 0;

    for (const m of origen) {
      const key = normalizeKey(m.nombre);
      if (existingNames.has(key)) {
        omitidos++;
        continue;
      }
      existingNames.add(key);

      payload.push({
        evento_id: destinoEventoId,
        nombre: m.nombre.trim(),
        telefono: m.telefono?.trim() || null,
        bio_base: incluirFotos ? m.bio_base : null,
        foto_url: incluirFotos ? m.foto_url : null,
        galeria_fotos: incluirFotos ? (m.galeria_fotos ?? []) : [],
        puede_votar: m.puede_votar,
        es_elegible: m.es_elegible,
        whatsapp_enviado: false,
        ha_votado: false,
      });
    }

    if (payload.length === 0) {
      return { ok: true, importados: 0, omitidos_duplicados: omitidos };
    }

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('miembros_evento')
      .insert(payload)
      .select('id');

    if (error) throw error;

    return {
      ok: true,
      importados: data?.length ?? payload.length,
      omitidos_duplicados: omitidos,
    };
  },
};
