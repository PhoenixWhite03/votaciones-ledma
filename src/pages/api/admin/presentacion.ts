import type { APIRoute } from 'astro';
import { adminService } from '@core/services/adminService';
import type { OrdenPresentacionItem } from '@core/types';
import { extractErrorMessage, jsonResponse, requireAdmin } from './_guard';

export const GET: APIRoute = async ({ url, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const slug = url.searchParams.get('slug')?.trim() ?? '';
    if (!slug) {
      return jsonResponse({ error: 'Falta el parámetro slug del evento.' }, 400);
    }

    const data = await adminService.getPresentacionData(slug);
    if (!data) {
      return jsonResponse({ error: 'Evento no encontrado.' }, 404);
    }

    return jsonResponse(data);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 500);
  }
};

export const PATCH: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      items?: OrdenPresentacionItem[];
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return jsonResponse(
        { error: 'Se requiere un arreglo items con la configuración de presentación.' },
        400,
      );
    }

    const invalid = body.items.some(
      (item) =>
        !item ||
        typeof item.id !== 'string' ||
        typeof item.orden_presentacion !== 'number' ||
        typeof item.incluir_en_presentacion !== 'boolean',
    );
    if (invalid) {
      return jsonResponse(
        { error: 'Cada elemento debe incluir id, orden_presentacion e incluir_en_presentacion.' },
        400,
      );
    }

    await adminService.actualizarConfigPresentacion(body.items);
    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};
