// SC-9 CORS: host routes allow exact desktop origins only; public routes send no CORS headers.
import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Env } from './env.ts';
import { isDevelopment } from './env.ts';

const TAURI_ORIGINS = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'];
/** Tauri dev server and the Vite preview used by the desktop Playwright suite. */
const DEV_ORIGINS = ['http://localhost:1420', 'http://localhost:4173'];

export function allowedOrigin(env: Env, origin: string | undefined): string | null {
  if (!origin) return null;
  if (TAURI_ORIGINS.includes(origin)) return origin;
  if (isDevelopment(env) && DEV_ORIGINS.includes(origin)) return origin;
  return null;
}

const isPublic = (path: string) => path.startsWith('/api/public/');

export const cors: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (isPublic(c.req.path)) return next();
  const allowed = allowedOrigin(c.env, c.req.header('Origin'));

  if (c.req.method === 'OPTIONS' && c.req.header('Access-Control-Request-Method')) {
    const headers = new Headers({ Vary: 'Origin' });
    if (allowed) {
      headers.set('Access-Control-Allow-Origin', allowed);
      headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      headers.set('Access-Control-Max-Age', '600');
    }
    return new Response(null, { status: 204, headers });
  }

  await next();
  c.res.headers.append('Vary', 'Origin');
  if (allowed) c.res.headers.set('Access-Control-Allow-Origin', allowed);
};
