/**
 * Factories exclusivas para el cliente de Supabase.
 * Ningún componente visual en `src/themes/` debe importar este módulo ni `@supabase/supabase-js`.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let publicClient: SupabaseClient | null = null;

function readEnv(key: string): string | undefined {
  const metaEnv = import.meta.env as unknown as Record<string, string | undefined>;
  if (metaEnv && typeof metaEnv[key] === 'string' && metaEnv[key].length > 0) {
    return metaEnv[key];
  }
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.[key];
}

/**
 * Cliente público (anon key). Seguro para navegador y SSR respetando RLS.
 */
export function getSupabasePublicClient(): SupabaseClient {
  if (publicClient) {
    return publicClient;
  }

  const url = readEnv('PUBLIC_SUPABASE_URL');
  const anonKey = readEnv('PUBLIC_SUPABASE_ANON_KEY');

  if (!url || !anonKey) {
    throw new Error(
      'Faltan variables PUBLIC_SUPABASE_URL o PUBLIC_SUPABASE_ANON_KEY en el entorno.',
    );
  }

  publicClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return publicClient;
}

/**
 * Cliente privilegiado (service_role key). Exclusivo de servidor SSR / endpoints.
 * Lanza un error inmediato si se invoca accidentalmente en el navegador.
 */
export function getSupabaseAdminClient(): SupabaseClient {
  if (typeof window !== 'undefined') {
    throw new Error(
      'getSupabaseAdminClient() solo puede ejecutarse en el servidor (SSR).',
    );
  }

  const url = readEnv('PUBLIC_SUPABASE_URL');
  const serviceRoleKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Faltan variables PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.',
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
