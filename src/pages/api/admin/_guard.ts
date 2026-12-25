import type { AstroCookies } from 'astro';
import {
  ADMIN_COOKIE_NAME,
  verifyAdminSessionToken,
} from '@core/services/adminAuth';

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function requireAdmin(cookies: AstroCookies): Promise<Response | null> {
  const token = cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminSessionToken(token);

  if (!session) {
    return jsonResponse(
      { error: 'Sesión administrativa no válida o expirada.' },
      401,
    );
  }

  return null;
}

export function extractErrorMessage(err: unknown, fallback = 'Error interno del servidor.'): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.length > 0) return msg;
  }
  return fallback;
}
