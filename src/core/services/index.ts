/**
 * Barrel público de servicios seguros para cliente/SSR.
 * Nota: `adminService` y `adminAuth` son SSR-only y se importan directamente
 * en endpoints `/api/admin/*` y páginas `.astro`.
 */

export { getSupabasePublicClient } from './supabaseClient';
export { votingService } from './votingService';
export { adminApiClient } from './adminApiClient';
