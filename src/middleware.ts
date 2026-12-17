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

const makeNonce = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
};

const cspHeader = (nonce: string): string =>
  [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' https://fonts.gstatic.com data:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    // Nível 2: nonce nos scripts inline (remove 'unsafe-inline'). SEM 'strict-dynamic'
    // porque strict-dynamic desabilita allowlist por host e bloqueou o script dinâmico
    // do Clerk UI (ui.browser.js). Mantemos allowlist explícita + nonce.
    `script-src 'self' 'nonce-${nonce}' https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com`,
    "connect-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://*.supabase.co wss://*.supabase.co https://clerk-telemetry.com",
    "frame-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    'upgrade-insecure-requests',
  ].join('; ');

const injectNonceIntoScripts = (html: string, nonce: string): string =>
  html.replace(/<script(\s|>)/g, (m, tail) => {
    // não duplica nonce se já existir
    if (m.includes('nonce=')) return m;
    return `<script nonce="${nonce}"${tail}`;
  });

export const onRequest: MiddlewareHandler = async (context, next) => {
  const response = await baseHandler(context, next);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return response;

  const nonce = makeNonce();
  const html = await response.text();
  const transformed = injectNonceIntoScripts(html, nonce);
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', cspHeader(nonce));
  return new Response(transformed, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
