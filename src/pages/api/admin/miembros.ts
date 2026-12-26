import type { APIRoute } from 'astro';
import { adminService } from '@core/services/adminService';
import type { ActualizarMiembroInput, ImportacionMiembroInput } from '@core/types';
import { extractErrorMessage, jsonResponse, requireAdmin } from './_guard';

export const POST: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as {
      action?: string;
      origen_evento_id?: string;
      destino_evento_id?: string;
      incluir_fotos?: boolean;
      evento_id?: string;
      rows?: ImportacionMiembroInput[];
    };

    if (body.action === 'copy_from_event') {
      if (!body.origen_evento_id || !body.destino_evento_id) {
        return jsonResponse(
          { error: 'Se requieren origen_evento_id y destino_evento_id.' },
          400,
        );
      }

      const result = await adminService.copiarCensoDesdeEvento(
        body.origen_evento_id,
        body.destino_evento_id,
        body.incluir_fotos ?? true,
      );
      return jsonResponse(result, 201);
    }

    if (!body.evento_id || !Array.isArray(body.rows) || body.rows.length === 0) {
      return jsonResponse(
        { error: 'Se requiere evento_id y al menos un miembro para importar.' },
        400,
      );
    }

    const miembros = await adminService.importarMiembrosMasivo(body.evento_id, body.rows);
    return jsonResponse({ miembros }, 201);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};

export const PATCH: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json()) as { id?: string } & ActualizarMiembroInput;
    if (!body.id) {
      return jsonResponse({ error: 'Falta el identificador del miembro.' }, 400);
    }

    const { id, ...patch } = body;
    const miembro = await adminService.actualizarMiembro(id, patch);
    return jsonResponse({ miembro });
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
      return jsonResponse({ error: 'Falta el identificador del miembro.' }, 400);
    }

    await adminService.eliminarMiembro(body.id);
    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};
