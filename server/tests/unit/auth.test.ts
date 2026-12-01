import { scryptSync } from 'node:crypto';
import type { Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdminToken,
  requireAdminAuth,
  verifyAdminToken,
  verifyPassword,
  type AuthenticatedRequest,
} from '../../src/utils/auth.ts';
import { prismaMock, resetPrismaMock } from '../helpers/prismaMock.ts';

const ADMIN = { id: 'admin-1', username: 'admin' };

function makeHash(password: string, salt = 'testsalt'): string {
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

function makeResponse() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  return res;
}

function makeRequest(headers: Record<string, string>): AuthenticatedRequest {
  return { headers } as unknown as AuthenticatedRequest;
}

describe('verifyPassword (scrypt)', () => {
  it('accepts the correct password and rejects a wrong one', () => {
    const hash = makeHash('S3cret-pass');
    expect(verifyPassword('S3cret-pass', hash)).toBe(true);
    expect(verifyPassword('wrong-pass', hash)).toBe(false);
  });

  it('rejects malformed or unsupported hashes', () => {
    expect(verifyPassword('x', 'plain-text')).toBe(false);
    expect(verifyPassword('x', 'bcrypt:salt:abcd')).toBe(false);
    expect(verifyPassword('x', 'scrypt::')).toBe(false);
  });
});

describe('admin token (HMAC-SHA256, 24h)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates a token that verifies back to its payload', () => {
    const payload = verifyAdminToken(createAdminToken(ADMIN));
    expect(payload).toMatchObject({ adminId: 'admin-1', username: 'admin' });
  });

  it('rejects a tampered payload or signature', () => {
    const [payload, signature] = createAdminToken(ADMIN).split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ adminId: 'evil', username: 'evil', exp: Date.now() + 100000 }),
    ).toString('base64url');

    expect(verifyAdminToken(`${forgedPayload}.${signature}`)).toBeNull();
    expect(verifyAdminToken(`${payload}.${signature}x`)).toBeNull();
  });

  it('rejects malformed tokens', () => {
    expect(verifyAdminToken('')).toBeNull();
    expect(verifyAdminToken('abc')).toBeNull();
    expect(verifyAdminToken('a.b.c')).toBeNull();
  });

  it('is valid for 24 hours and expired afterwards', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-03T05:00:00Z'));
    const token = createAdminToken(ADMIN);

    vi.setSystemTime(new Date('2026-01-04T04:59:00Z')); // 23h59m later
    expect(verifyAdminToken(token)).not.toBeNull();

    vi.setSystemTime(new Date('2026-01-04T05:00:01Z')); // just over 24h
    expect(verifyAdminToken(token)).toBeNull();
  });
});

describe('requireAdminAuth middleware', () => {
  beforeEach(() => {
    resetPrismaMock();
  });

  it('returns 401 when no token is provided', async () => {
    const res = makeResponse();
    const next = vi.fn();

    await requireAdminAuth(makeRequest({}), res as unknown as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      message: 'دسترسی غیرمجاز. لطفاً ابتدا وارد حساب مدیریت شوید.',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 for an invalid token', async () => {
    const res = makeResponse();
    const next = vi.fn();

    await requireAdminAuth(
      makeRequest({ authorization: 'Bearer invalid.token' }),
      res as unknown as Response,
      next,
    );

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      message: 'نشست کاربری شما منقضی یا نامعتبر است. لطفاً دوباره وارد شوید.',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when the admin is inactive or missing in the database', async () => {
    prismaMock.admin.findUnique.mockResolvedValue({ id: ADMIN.id, isActive: false });
    const res = makeResponse();
    const next = vi.fn();

    await requireAdminAuth(
      makeRequest({ authorization: `Bearer ${createAdminToken(ADMIN)}` }),
      res as unknown as Response,
      next,
    );

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: 'حساب کاربری مدیریت غیرفعال است یا یافت نشد.' });
    expect(next).not.toHaveBeenCalled();
  });

  it.each([
    ['Authorization: Bearer', (t: string) => ({ authorization: `Bearer ${t}` })],
    ['X-Admin-Token', (t: string) => ({ 'x-admin-token': t })],
  ])('accepts a valid token sent via %s for an active admin', async (_name, buildHeaders) => {
    prismaMock.admin.findUnique.mockResolvedValue({ id: ADMIN.id, isActive: true });
    const res = makeResponse();
    const next = vi.fn();
    const req = makeRequest(buildHeaders(createAdminToken(ADMIN)));

    await requireAdminAuth(req, res as unknown as Response, next);

    expect(next).toHaveBeenCalledOnce();
    expect(req.admin).toMatchObject({ adminId: 'admin-1', username: 'admin' });
    expect(res.status).not.toHaveBeenCalled();
  });
});
