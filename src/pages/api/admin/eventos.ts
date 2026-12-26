import type { APIRoute } from 'astro';
import { adminService } from '@core/services/adminService';
import type { ActualizarEventoInput, CrearEventoInput } from '@core/types';
import { extractErrorMessage, jsonResponse, requireAdmin } from './_guard';

export const POST: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as Partial<CrearEventoInput>;
    if (!body.titulo?.trim() || !body.slug?.trim()) {
      return jsonResponse({ error: 'Título y slug son obligatorios.' }, 400);
    }

    const evento = await adminService.crearEvento({
      slug: body.slug,
      titulo: body.titulo,
      descripcion: body.descripcion ?? null,
      activo: body.activo ?? true,
      resultados_publicos: body.resultados_publicos ?? false,
    });

    return jsonResponse({ evento }, 201);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};

export const PATCH: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as { id?: string } & ActualizarEventoInput;
    if (!body.id) {
      return jsonResponse({ error: 'Falta el identificador del evento.' }, 400);
    }

    const { id, ...patch } = body;
    const evento = await adminService.actualizarEvento(id, patch);
    return jsonResponse({ evento });
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      confirmSlug?: string;
    };

    if (!body.id || !body.confirmSlug?.trim()) {
      return jsonResponse(
        { error: 'Se requiere id y confirmSlug para eliminar el evento.' },
        400,
      );
    }

    const result = await adminService.eliminarEvento(body.id, body.confirmSlug);
    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};
