import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';

// Try loading local .env first, then root .env if in monorepo
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isLocalDev = nodeEnv === 'development' || nodeEnv === 'test';
const isProd = !isLocalDev;

const INSECURE_DEFAULT_SECRETS = new Set([
  'studyflow_default_secret_key_change_me',
  'studyflow_cookie_secret',
  'studyflow_super_secret_jwt_key_production_2026',
  'studyflow_cookie_secret_key_production_2026',
  'replace_with_a_secure_random_jwt_secret_production',
  'replace_with_a_secure_random_cookie_secret_production',
  'change_me',
  'secret',
]);

function resolveSecret(name: string, rawValue: string | undefined): string {
  const trimmed = rawValue?.trim();
  if (trimmed && !INSECURE_DEFAULT_SECRETS.has(trimmed)) {
    if (isProd && trimmed.length < 32) {
      throw new Error(
        `[Security] ${name} must be at least 32 characters long in production environment.`
      );
    }
    return trimmed;
  }
  if (isProd) {
    throw new Error(
      `[Security] Missing or insecure ${name} in production environment. Set a strong random secret before starting.`
    );
  }
  // In non-production, generate an ephemeral per-process CSPRNG secret when unset
  return crypto.randomBytes(32).toString('hex');
}

let databaseUrl = process.env.DATABASE_URL || '';

// Automatically enforce ?pgbouncer=true for Supabase transaction pooler to avoid Postgres Error 26000
if (
  databaseUrl &&
  (databaseUrl.includes('pooler.supabase.com') || databaseUrl.includes(':6543')) &&
  !databaseUrl.includes('pgbouncer=true')
) {
  const separator = databaseUrl.includes('?') ? '&' : '?';
  databaseUrl = `${databaseUrl}${separator}pgbouncer=true`;
  process.env.DATABASE_URL = databaseUrl;
}

const cookieSameSiteRaw = process.env.COOKIE_SAME_SITE?.trim().toLowerCase();
const cookieSameSite: 'lax' | 'strict' | 'none' =
  cookieSameSiteRaw === 'none' || cookieSameSiteRaw === 'strict' || cookieSameSiteRaw === 'lax'
    ? cookieSameSiteRaw
    : isProd
      ? 'none'
      : 'lax';

export const env = {
  PORT: parseInt(process.env.PORT || '4000', 10),
  NODE_ENV: nodeEnv,
  IS_LOCAL_DEV: isLocalDev,
  DATABASE_URL: databaseUrl,
  JWT_SECRET: resolveSecret('JWT_SECRET', process.env.JWT_SECRET),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  COOKIE_SECRET: resolveSecret('COOKIE_SECRET', process.env.COOKIE_SECRET),
  COOKIE_SAME_SITE: cookieSameSite,
  TRUST_PROXY: process.env.TRUST_PROXY?.trim() || '1',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || '',
  ALLOW_LOCALHOST_ORIGINS: process.env.ALLOW_LOCALHOST_ORIGINS === 'true' || isLocalDev,
};
