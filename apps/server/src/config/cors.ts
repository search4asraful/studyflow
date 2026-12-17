import { env } from './env';
import { ForbiddenError } from '../utils/errors';

/**
 * Computes the strict CORS allowlist from environment configuration.
 * Avoids wildcard origin reflection and overly broad domain suffix matching.
 */
export function getAllowedOrigins(): string[] {
  const configured = env.ALLOWED_ORIGINS
    ? env.ALLOWED_ORIGINS.split(',')
        .map((o) => o.trim().replace(/\/$/, ''))
        .filter(Boolean)
    : [];

  const origins = [
    env.FRONTEND_URL.replace(/\/$/, ''),
    ...configured,
  ];

  // Only allow localhost dev origins when explicitly enabled (local dev/test)
  if (env.ALLOW_LOCALHOST_ORIGINS) {
    origins.push('http://localhost:3000', 'http://127.0.0.1:3000');
  }

  return Array.from(new Set(origins));
}

export function isAllowedOrigin(origin: string): boolean {
  const cleanOrigin = origin.replace(/\/$/, '');
  return getAllowedOrigins().includes(cleanOrigin);
}

/**
 * Strict CORS origin callback shared by Express and Socket.IO.
 * Denies unknown origins with 403 ForbiddenError instead of reflecting them or returning 500.
 */
export function corsOriginValidator(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
): void {
  // Allow non-browser requests with no Origin header (e.g. curl, health checks, server-to-server)
  if (!origin) {
    return callback(null, true);
  }

  if (isAllowedOrigin(origin)) {
    return callback(null, true);
  }

  return callback(new ForbiddenError('Origin not allowed by CORS policy'), false);
}
