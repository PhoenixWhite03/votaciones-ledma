import type { APIRoute } from 'astro';
import { ADMIN_COOKIE_NAME } from '@core/services/adminAuth';
import { jsonResponse } from './_guard';

export const POST: APIRoute = async ({ cookies }) => {
  cookies.delete(ADMIN_COOKIE_NAME, { path: '/' });
  return jsonResponse({ ok: true });
};
