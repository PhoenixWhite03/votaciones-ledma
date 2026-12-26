import type { APIRoute } from 'astro';
import { adminService } from '@core/services/adminService';
import type { ActualizarCategoriaInput, CrearCategoriaInput } from '@core/types';
import { extractErrorMessage, jsonResponse, requireAdmin } from './_guard';

export const POST: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as Partial<CrearCategoriaInput>;
    if (!body.evento_id || !body.titulo?.trim() || !body.modo_votacion) {
      return jsonResponse(
        { error: 'evento_id, titulo y modo_votacion son obligatorios.' },
        400,
      );
    }

    const categoria = await adminService.crearCategoria({
      evento_id: body.evento_id,
      orden: typeof body.orden === 'number' ? body.orden : 1,
      modo_votacion: body.modo_votacion,
      etiqueta_tipo:
        body.etiqueta_tipo?.trim() ||
        (body.modo_votacion === 'oficial' ? 'ELECCIÓN OFICIAL' : 'ENCUESTA CONSULTIVA'),
      titulo: body.titulo,
      descripcion: body.descripcion ?? null,
      funciones_detalladas: body.funciones_detalladas ?? null,
      permite_voto_blanco: body.permite_voto_blanco ?? true,
      incluir_en_presentacion: body.incluir_en_presentacion ?? true,
      orden_presentacion:
        typeof body.orden_presentacion === 'number'
          ? body.orden_presentacion
          : typeof body.orden === 'number'
            ? body.orden
            : 1,
    });

    return jsonResponse({ categoria }, 201);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};

export const PATCH: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as { id?: string } & ActualizarCategoriaInput;
    if (!body.id) {
      return jsonResponse({ error: 'Falta el identificador de la categoría.' }, 400);
    }

    const { id, ...patch } = body;
    const categoria = await adminService.actualizarCategoria(id, patch);
    return jsonResponse({ categoria });
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as { id?: string };
    if (!body.id) {
      return jsonResponse({ error: 'Falta el identificador de la categoría.' }, 400);
    }

    await adminService.eliminarCategoria(body.id);
    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};
