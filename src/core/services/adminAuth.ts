/**
 * Utilidades SSR de autenticación para el panel `/admin`.
 * Usa Web Crypto (HMAC-SHA256) y cookies HTTP-only firmadas.
 * Nunca importar desde el navegador ni desde `src/themes/`.
 */

import type { AdminSession } from '../types';

export const ADMIN_COOKIE_NAME = 'vl_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas

function readServerEnv(key: string): string | undefined {
  const metaEnv = import.meta.env as unknown as Record<string, string | undefined>;
  if (metaEnv && typeof metaEnv[key] === 'string' && metaEnv[key].length > 0) {
    return metaEnv[key];
  }
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.[key];
}

function assertServer(): void {
  if (typeof window !== 'undefined') {
    throw new Error('adminAuth solo puede ejecutarse en el servidor (SSR).');
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256(value: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

async function signPayload(payloadB64: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  return bytesToBase64Url(new Uint8Array(signature));
}

function getSigningSecret(): string {
  const secret = readServerEnv('ADMIN_SESSION_SECRET') || readServerEnv('ADMIN_PASSWORD');
  if (!secret) {
    throw new Error('Faltan ADMIN_SESSION_SECRET o ADMIN_PASSWORD en las variables de entorno.');
  }
  return secret;
}

export function isAdminConfigured(): boolean {
  assertServer();
  return Boolean(readServerEnv('ADMIN_PASSWORD'));
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  assertServer();
  const expected = readServerEnv('ADMIN_PASSWORD');
  if (!expected || !password) return false;

  const [a, b] = await Promise.all([sha256(password), sha256(expected)]);
  return constantTimeEqual(a, b);
}

export async function createAdminSessionToken(): Promise<string> {
  assertServer();
  const now = Date.now();
  const session: AdminSession = {
    authenticated: true,
    issuedAt: now,
    expiresAt: now + SESSION_TTL_SECONDS * 1000,
  };
  const payloadBytes = new TextEncoder().encode(JSON.stringify(session));
  const payloadB64 = bytesToBase64Url(payloadBytes);
  const signatureB64 = await signPayload(payloadB64, getSigningSecret());
  return `${payloadB64}.${signatureB64}`;
}

export async function verifyAdminSessionToken(
  token: string | undefined | null,
): Promise<AdminSession | null> {
  assertServer();
  if (!token || !token.includes('.')) return null;

  try {
    const [payloadB64, sigB64] = token.split('.');
    if (!payloadB64 || !sigB64) return null;

    const expectedSig = await signPayload(payloadB64, getSigningSecret());
    const providedBytes = base64UrlToBytes(sigB64);
    const expectedBytes = base64UrlToBytes(expectedSig);

    if (!constantTimeEqual(providedBytes, expectedBytes)) {
      return null;
    }

    const decoded = new TextDecoder().decode(base64UrlToBytes(payloadB64));
    const parsed = JSON.parse(decoded) as Partial<AdminSession>;

    if (
      parsed.authenticated !== true ||
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt <= Date.now()
    ) {
      return null;
    }

    return {
      authenticated: true,
      issuedAt: typeof parsed.issuedAt === 'number' ? parsed.issuedAt : 0,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function getAdminCookieOptions(isProd: boolean) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: isProd,
    maxAge: SESSION_TTL_SECONDS,
  };
}
