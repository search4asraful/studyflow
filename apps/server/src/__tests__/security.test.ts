import { describe, it, expect, vi } from 'vitest';
import { corsOriginValidator } from '../config/cors';
import { ForbiddenError } from '../utils/errors';
import { createRateLimiter } from '../middleware/rateLimit';
import { RoomActivityService } from '../services/activityMemory';
import {
  updateProfileSchema,
  changePasswordSchema,
  roomChatPayloadSchema,
  updateMemberRoleSchema,
  skipTimerBodySchema,
} from '../shared';

describe('Security Audit Regression Tests', () => {
  it('rejects untrusted CORS origins with 403 ForbiddenError including arbitrary vercel.app subdomains', () => {
    const evilCb = vi.fn();
    corsOriginValidator('https://evil.example.com', evilCb);
    expect(evilCb).toHaveBeenCalledWith(expect.any(ForbiddenError), false);
    expect(evilCb.mock.calls[0][0].statusCode).toBe(403);

    const vercelCb = vi.fn();
    corsOriginValidator('https://attacker-phishing.vercel.app', vercelCb);
    expect(vercelCb).toHaveBeenCalledWith(expect.any(ForbiddenError), false);
    expect(vercelCb.mock.calls[0][0].statusCode).toBe(403);

    const noOriginCb = vi.fn();
    corsOriginValidator(undefined, noOriginCb);
    expect(noOriginCb).toHaveBeenCalledWith(null, true);
  });

  it('blocks dangerous URL schemes in avatarUrl', () => {
    expect(updateProfileSchema.safeParse({ avatarUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ avatarUrl: 'data:text/html,<script>alert(1)</script>' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ avatarUrl: 'vbscript:msgbox(1)' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ avatarUrl: 'https://images.unsplash.com/photo-1.jpg' }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ avatarUrl: 'http://localhost:3000/avatar.png' }).success).toBe(true);
  });

  it('enforces max length on password change', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'old',
      newPassword: 'a'.repeat(101),
    });
    expect(result.success).toBe(false);
  });

  it('validates room chat payloads and rejects oversized messages', () => {
    expect(roomChatPayloadSchema.safeParse({ roomId: 'room-1', message: 'Hello!' }).success).toBe(true);
    expect(roomChatPayloadSchema.safeParse({ roomId: 'room-1', message: '   ' }).success).toBe(false);
    expect(roomChatPayloadSchema.safeParse({ roomId: 'room-1', message: 'x'.repeat(2001) }).success).toBe(false);
    expect(roomChatPayloadSchema.safeParse({ roomId: 'room-1', message: { bad: true } }).success).toBe(false);
  });

  it('validates member role and timer skip payloads', () => {
    expect(updateMemberRoleSchema.safeParse({ role: 'SUPERADMIN' }).success).toBe(false);
    expect(updateMemberRoleSchema.safeParse({ role: 'MODERATOR' }).success).toBe(true);

    expect(skipTimerBodySchema.safeParse({ targetPhase: 'INVALID' }).success).toBe(false);
    expect(skipTimerBodySchema.safeParse({ targetPhase: 'SHORT_BREAK' }).success).toBe(true);
    expect(skipTimerBodySchema.safeParse({}).success).toBe(true);
  });

  it('rate limiter blocks requests after exceeding threshold', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });
    const req: any = { ip: '127.0.0.1', baseUrl: '/api/auth', path: '/login', socket: {} };
    const makeRes = () => {
      const res: any = {
        statusCode: 200,
        headers: {} as Record<string, string>,
        body: null,
        setHeader(k: string, v: string) {
          this.headers[k] = v;
        },
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        json(payload: any) {
          this.body = payload;
          return this;
        },
      };
      return res;
    };

    const next1 = vi.fn();
    limiter(req, makeRes(), next1);
    expect(next1).toHaveBeenCalledTimes(1);

    const next2 = vi.fn();
    limiter(req, makeRes(), next2);
    expect(next2).toHaveBeenCalledTimes(1);

    const next3 = vi.fn();
    const res3 = makeRes();
    limiter(req, res3, next3);
    expect(next3).not.toHaveBeenCalled();
    expect(res3.statusCode).toBe(429);
  });

  it('rate limiter normalizes case and trailing slashes to prevent bypasses', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });
    const makeRes = () => ({
      statusCode: 200,
      headers: {} as Record<string, string>,
      body: null as any,
      setHeader(k: string, v: string) {
        this.headers[k] = v;
      },
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(payload: any) {
        this.body = payload;
        return this;
      },
    });

    const next1 = vi.fn();
    limiter({ ip: '10.0.0.1', baseUrl: '/api/auth', path: '/login', socket: {} } as any, makeRes() as any, next1);
    expect(next1).toHaveBeenCalledTimes(1);

    const next2 = vi.fn();
    limiter({ ip: '10.0.0.1', baseUrl: '/api/auth', path: '/login/', socket: {} } as any, makeRes() as any, next2);
    expect(next2).toHaveBeenCalledTimes(1);

    const next3 = vi.fn();
    const res3 = makeRes();
    limiter({ ip: '10.0.0.1', baseUrl: '/api/auth', path: '/LOGIN', socket: {} } as any, res3 as any, next3);
    expect(next3).not.toHaveBeenCalled();
    expect(res3.statusCode).toBe(429);
  });

  it('rate limiter normalizes percent-encoded paths to prevent bypasses', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });
    const makeRes = () => ({
      statusCode: 200,
      headers: {} as Record<string, string>,
      body: null as any,
      setHeader(k: string, v: string) {
        this.headers[k] = v;
      },
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(payload: any) {
        this.body = payload;
        return this;
      },
    });

    const next1 = vi.fn();
    limiter({ ip: '10.0.0.2', baseUrl: '/api/auth', path: '/login', socket: {} } as any, makeRes() as any, next1);
    expect(next1).toHaveBeenCalledTimes(1);

    const next2 = vi.fn();
    limiter({ ip: '10.0.0.2', baseUrl: '/api/auth', path: '/%6cogin', socket: {} } as any, makeRes() as any, next2);
    expect(next2).toHaveBeenCalledTimes(1);

    const next3 = vi.fn();
    const res3 = makeRes();
    limiter({ ip: '10.0.0.2', baseUrl: '/api/auth', path: '/%4cogin/', socket: {} } as any, res3 as any, next3);
    expect(next3).not.toHaveBeenCalled();
    expect(res3.statusCode).toBe(429);
  });

  it('bounds RoomActivityService memory across many rooms', () => {
    for (let i = 0; i < 510; i++) {
      RoomActivityService.broadcastActivity(`sec-test-room-${i}`, {
        userId: 'u1',
        userName: 'User',
        action: 'CHAT_MESSAGE',
        details: 'hi',
      });
    }
    // Oldest rooms should have been evicted once MAX_ROOMS (500) was exceeded
    expect(RoomActivityService.getRecentActivities('sec-test-room-0')).toHaveLength(0);
    expect(RoomActivityService.getRecentActivities('sec-test-room-509')).toHaveLength(1);

    for (let i = 0; i < 510; i++) {
      RoomActivityService.clearRoom(`sec-test-room-${i}`);
    }
  });
});
