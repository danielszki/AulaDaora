import { clerkMiddleware } from '@clerk/astro/server';
import type { MiddlewareHandler } from 'astro';
import { clerkEnabled } from './lib/clerk';

/**
 * O Clerk exige as chaves no runtime. Sem elas, `authenticateRequest` lança
 * "Publishable key is missing" e derruba TODAS as rotas do site com 500.
 *
 * O predicado é o mesmo de astro.config.mjs, garantindo que middleware e
 * integração do Clerk fiquem sempre coerentes.
 */
const clerkAtivo = clerkEnabled();

if (!clerkAtivo) {
  console.warn(
    '[auth] Clerk inativo (chaves ausentes). Defina PUBLIC_CLERK_PUBLISHABLE_KEY e CLERK_SECRET_KEY para habilitar o login social.',
  );
}

const baseHandler: MiddlewareHandler = clerkAtivo ? clerkMiddleware() : (_context, next) => next();

function makeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function cspHeader(nonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' https://fonts.gstatic.com data:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    `script-src 'nonce-${nonce}' 'strict-dynamic' 'self' https: 'unsafe-inline'`,
    "connect-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://*.supabase.co wss://*.supabase.co https://clerk-telemetry.com",
    "frame-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "upgrade-insecure-requests",
  ].join('; ');
}

function cspHeaderStrict(nonce: string): string {
  // Strict: no 'unsafe-inline' for scripts (CSP3 browsers ignore it when nonce present anyway, but we omit it).
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' https://fonts.gstatic.com data:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    `script-src 'nonce-${nonce}' 'strict-dynamic' 'self' https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com`,
    "connect-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://*.supabase.co wss://*.supabase.co https://clerk-telemetry.com",
    "frame-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "upgrade-insecure-requests",
  ].join('; ');
}

export const onRequest: MiddlewareHandler = async (context, next) => {
  const response = await baseHandler(context, next);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    return response;
  }
  const nonce = makeNonce();
  const html = await response.text();
  // Add nonce to script tags that don't already have one.
  const transformed = html.replace(/<script(\s|>)/gi, (m, p1) => {
    // avoid double-nonce
    if (m.toLowerCase().includes('nonce=')) return m;
    return `<script nonce="${nonce}"${p1}`;
  });
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', cspHeaderStrict(nonce));
  return new Response(transformed, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
