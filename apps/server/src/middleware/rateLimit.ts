import { Request, Response, NextFunction } from 'express';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
  maxBuckets?: number;
  keyPrefix?: string;
}

function normalizeRateLimitPath(baseUrl: string, path: string): string {
  const rawCombined = `${baseUrl || ''}${path || ''}`;
  let decoded = rawCombined;
  try {
    decoded = decodeURIComponent(rawCombined);
  } catch {
    // Keep raw path if percent-encoding is malformed
  }
  const combined = decoded
    .toLowerCase()
    .replace(/\/{2,}/g, '/');
  if (combined.length > 1 && combined.endsWith('/')) {
    return combined.slice(0, -1);
  }
  return combined || '/';
}

/**
 * Lightweight, zero-dependency in-memory rate limiter suitable for low-RAM hosts.
 * Normalizes route paths to prevent case/trailing-slash bypasses and bounds memory usage.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const {
    windowMs,
    max,
    message = 'Too many requests, please try again later.',
    maxBuckets = 10_000,
  } = options;

  const buckets = new Map<string, RateLimitBucket>();

  const pruneExpired = (now: number) => {
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  };

  // Prune expired buckets once per window (unref so it never blocks graceful exit / tests)
  const cleanupTimer = setInterval(() => {
    pruneExpired(Date.now());
  }, windowMs);
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  return (req: Request, res: Response, next: NextFunction) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const routeKey = options.keyPrefix ?? normalizeRateLimitPath(req.baseUrl, req.path);
    const key = `${clientIp}:${routeKey}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= maxBuckets) {
        pruneExpired(now);
        if (buckets.size >= maxBuckets) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey !== undefined) {
            buckets.delete(oldestKey);
          }
        }
      }
      bucket = { count: 1, resetAt: now + windowMs };
      buckets.set(key, bucket);
    } else {
      bucket.count += 1;
    }

    const remaining = Math.max(0, max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        error: message,
      });
    }

    next();
  };
}
