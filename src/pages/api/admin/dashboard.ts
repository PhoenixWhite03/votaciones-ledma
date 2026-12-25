import type { APIRoute } from 'astro';
import { adminService } from '@core/services/adminService';
import { extractErrorMessage, jsonResponse, requireAdmin } from './_guard';

export const GET: APIRoute = async ({ cookies, url }) => {
  const denied = await requireAdmin(cookies);
  if (denied) return denied;

  try {
    const eventoId = url.searchParams.get('eventoId');
    const data = await adminService.getDashboardData(eventoId);
    return jsonResponse(data);
  } catch (err) {
    return jsonResponse({ error: extractErrorMessage(err) }, 500);
  }
};
