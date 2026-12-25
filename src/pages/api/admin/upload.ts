import type { APIRoute } from 'astro';
import { adminService } from '@core/services/adminService';
import { extractErrorMessage, jsonResponse, requireAdmin } from './_guard';

export const POST: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const folderRaw = formData.get('folder');
    const folder = typeof folderRaw === 'string' && folderRaw.trim() ? folderRaw.trim() : 'general';

    if (!(file instanceof File)) {
      return jsonResponse({ error: 'No se recibió un archivo de imagen válido.' }, 400);
    }

    const url = await adminService.subirFotoCandidato(file, folder);
    return jsonResponse({ url }, 201);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const body = (await request.json().catch(() => ({}))) as { url?: string };
    const url = typeof body.url === 'string' ? body.url.trim() : '';

    if (!url) {
      return jsonResponse({ error: 'Falta la URL de la imagen a eliminar.' }, 400);
    }

    const deleted = await adminService.eliminarFotoStorage(url);
    return jsonResponse({ ok: true, deleted });
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 400);
  }
};
