import http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { corsOriginValidator, isAllowedOrigin } from './config/cors';
import { prisma } from './config/prisma';
import { apiRouter } from './routes';
import { errorHandler } from './middleware/errorHandler';
import { nativeCompression } from './middleware/compression';
import { setupSocketServer } from './sockets/socketServer';
import { TimerService } from './services/timerService';
import { ForbiddenError } from './utils/errors';

const app = express();
const server = http.createServer(app);

// Hide framework fingerprint header
app.disable('x-powered-by');

// Enable trust proxy for Render / reverse proxies (needed for secure cookies & rate-limit IP)
const trustProxyValue =
  env.TRUST_PROXY === 'false'
    ? false
    : env.TRUST_PROXY === 'true'
      ? true
      : /^\d+$/.test(env.TRUST_PROXY)
        ? parseInt(env.TRUST_PROXY, 10)
        : env.TRUST_PROXY;
app.set('trust proxy', trustProxyValue);

// Standard HTTP security headers
app.use((_req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (!env.IS_LOCAL_DEV) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Strict Cross-Origin Resource Sharing
app.use(
  cors({
    origin: corsOriginValidator,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// High performance response compression for low-RAM / single-core hosts
app.use(nativeCompression);

// Standard Middlewares with explicit body size limits
app.use(cookieParser(env.COOKIE_SECRET));
app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true, limit: '200kb' }));

// Defense-in-depth CSRF protection for cookie-authenticated state-changing API requests
app.use((req: Request, _res: Response, next) => {
  const isStateChanging =
    req.method === 'POST' ||
    req.method === 'PUT' ||
    req.method === 'PATCH' ||
    req.method === 'DELETE';

  if (isStateChanging && req.path.toLowerCase().startsWith('/api') && req.cookies?.access_token) {
    const secFetchSite = req.headers['sec-fetch-site'];
    const origin = req.headers.origin;
    const referer = req.headers.referer;

    if (origin) {
      if (!isAllowedOrigin(origin)) {
        return next(new ForbiddenError('Cross-site request blocked by CSRF policy'));
      }
    } else if (referer) {
      try {
        const refererOrigin = new URL(referer).origin;
        if (!isAllowedOrigin(refererOrigin)) {
          return next(new ForbiddenError('Cross-site request blocked by CSRF policy'));
        }
      } catch {
        return next(new ForbiddenError('Invalid Referer header'));
      }
    } else if (secFetchSite === 'cross-site') {
      return next(new ForbiddenError('Cross-site request blocked by CSRF policy'));
    }
  }
  next();
});

// Lightweight cache headers for low-RAM backends (enables conditional 304 Not Modified)
app.use((req, res, next) => {
  if (req.method === 'GET' && req.path.startsWith('/api')) {
    // Exclude auth check from public caching, but allow private revalidation
    if (req.path.startsWith('/api/auth/me')) {
      res.setHeader('Cache-Control', 'private, no-cache');
    } else {
      res.setHeader('Cache-Control', 'private, no-cache, stale-while-revalidate=30');
    }
  }
  next();
});

// Root & Health Check Endpoints (for Render health checks and probes)
app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({ name: 'StudyFlow API', status: 'online' });
});
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api', apiRouter);

// Centralized Error Handler
app.use(errorHandler);

// Setup Real-Time WebSockets
setupSocketServer(server);

// Boot sequence
async function bootstrap() {
  try {
    await prisma.$connect();
    console.log('📦 Connected to PostgreSQL database');

    // Restore timer states from database
    await TimerService.initializeFromDatabase();

    server.listen(env.PORT, () => {
      console.log(`🚀 StudyFlow Server listening on port ${env.PORT} [${env.NODE_ENV}]`);
    });
  } catch (error) {
    console.error('Fatal initialization error:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(async () => {
    await prisma.$disconnect();
    console.log('HTTP server closed, database disconnected');
    process.exit(0);
  });
});

process.on('SIGINT', async () => {
  console.log('SIGINT signal received: closing HTTP server');
  server.close(async () => {
    await prisma.$disconnect();
    console.log('HTTP server closed, database disconnected');
    process.exit(0);
  });
});

bootstrap();
