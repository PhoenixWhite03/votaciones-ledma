import type { APIRoute } from 'astro';
import { adminService } from '@core/services/adminService';
import type { ReiniciarUrnaInput } from '@core/types';
import { extractErrorMessage, jsonResponse, requireAdmin } from './_guard';

export const POST: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      confirmSlug?: string;
    } & ReiniciarUrnaInput;

    if (!body.id || !body.confirmSlug?.trim()) {
      return jsonResponse(
        { error: 'Se requiere id y confirmSlug para reiniciar la urna.' },
        400,
      );
    }

    const result = await adminService.reiniciarUrna(body.id, body.confirmSlug, {
      ocultar_resultados: body.ocultar_resultados,
      reiniciar_whatsapp: body.reiniciar_whatsapp,
    });

    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};
