import type { APIRoute } from 'astro';
import { adminService } from '@core/services/adminService';
import type { ActualizarOpcionInput, CrearOpcionInput } from '@core/types';
import { extractErrorMessage, jsonResponse, requireAdmin } from './_guard';

export const POST: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as Partial<CrearOpcionInput>;
    if (!body.categoria_id || (!body.nombre?.trim() && !body.miembro_id)) {
      return jsonResponse(
        { error: 'categoria_id y nombre (o miembro_id) son obligatorios.' },
        400,
      );
    }

    const opcion = await adminService.crearOpcion({
      categoria_id: body.categoria_id,
      miembro_id: body.miembro_id ?? null,
      nombre: body.nombre ?? '',
      detalle: body.detalle ?? null,
      bio_extendida: body.bio_extendida ?? null,
      propuestas: body.propuestas ?? null,
      foto_url: body.foto_url ?? null,
      galeria_fotos: body.galeria_fotos,
      es_voto_blanco: body.es_voto_blanco ?? false,
      orden: typeof body.orden === 'number' ? body.orden : 1,
    });

    return jsonResponse({ opcion }, 201);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};

export const PATCH: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as { id?: string } & ActualizarOpcionInput;
    if (!body.id) {
      return jsonResponse({ error: 'Falta el identificador de la opción.' }, 400);
    }

    const { id, ...patch } = body;
    const opcion = await adminService.actualizarOpcion(id, patch);
    return jsonResponse({ opcion });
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
      return jsonResponse({ error: 'Falta el identificador de la opción.' }, 400);
    }

    await adminService.eliminarOpcion(body.id);
    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};
