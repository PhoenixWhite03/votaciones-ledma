import type { APIRoute } from 'astro';
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getAdminCookieOptions,
  isAdminConfigured,
  verifyAdminPassword,
} from '@core/services/adminAuth';
import { extractErrorMessage, jsonResponse } from './_guard';

export const POST: APIRoute = async ({ request, cookies, url }) => {
  try {
    if (!isAdminConfigured()) {
      return jsonResponse(
        { error: 'Falta configurar ADMIN_PASSWORD en las variables de entorno.' },
        500,
      );
    }

    const body = (await request.json().catch(() => ({}))) as { password?: string };
    const password = typeof body.password === 'string' ? body.password : '';

    const valid = await verifyAdminPassword(password);
    if (!valid) {
      return jsonResponse({ error: 'Contraseña incorrecta.' }, 401);
    }

    const token = await createAdminSessionToken();
    const isProd = url.protocol === 'https:';
    cookies.set(ADMIN_COOKIE_NAME, token, getAdminCookieOptions(isProd));

    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 500);
  }
};
