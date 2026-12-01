// fhss-synced-file

import { createSecretKey } from 'crypto';
import { FastifyReply, FastifyRequest } from 'fastify';
import { SignJWT } from 'jose';
import * as jose from 'jose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockEnv = {
  JWT_SECRET: 'test-jwt-secret',
  SELF_URL: 'https://dibs.test',
  ACCESS_TOKEN_TIMESPAN_SECONDS: 900,
  REFRESH_TOKEN_TIMESPAN_SECONDS: 3600,
  PASSPHRASE_TOKEN_TIMESPAN_SECONDS: 120,
};

const loggerErrorMock = vi.fn();

vi.mock('../../../../env', () => ({
  getEnv: () => mockEnv,
  checkTestEnv: () => true,
}));

vi.mock('../../../utils/logger/logger', () => ({
  getBaseLogger: () => ({
    error: loggerErrorMock,
  }),
}));

import { clearAuthCookie, setAuthCookie, verifyAuthCookie } from './auth';
import { tokenConfigMap, TokenType } from './auth.types';

const secret = createSecretKey(mockEnv.JWT_SECRET, 'utf-8');

function makeReply() {
  return {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  } as unknown as FastifyReply;
}

function makeRequest(
  cookies: Record<string, string | undefined>
): FastifyRequest {
  return { cookies } as unknown as FastifyRequest;
}

async function issueToken(
  type: TokenType,
  {
    payload = {},
    subject = 'user-123',
    issuer = mockEnv.SELF_URL,
    audience = tokenConfigMap[type].path,
    exp = '10 minutes',
    signingKey = secret,
  }: {
    payload?: Record<string, unknown>;
    subject?: string | undefined;
    issuer?: string;
    audience?: string;
    exp?: string | number;
    signingKey?: Parameters<SignJWT['sign']>[0];
  } = {}
) {
  const token = new SignJWT({ type, ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(exp)
    .setIssuedAt();

  if (subject !== undefined) {
    token.setSubject(subject);
  }

  return token.sign(signingKey);
}

describe('auth service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('sets a signed auth cookie with the expected default options', async () => {
    const res = makeReply();

    await setAuthCookie(res, 'access', 'user-123');

    expect(res.cookie).toHaveBeenCalledOnce();
    const [name, token, options] = vi.mocked(res.cookie).mock.calls[0]!;

    expect(name).toBe('access');
    expect(options).toEqual({
      httpOnly: true,
      secure: 'auto',
      sameSite: 'strict',
      path: '/api',
      maxAge: mockEnv.ACCESS_TOKEN_TIMESPAN_SECONDS,
    });

    const { payload } = await jose.jwtVerify(token, secret, {
      issuer: mockEnv.SELF_URL,
      audience: '/api',
    });

    expect(payload['type']).toBe('access');
    expect(payload.sub).toBe('user-123');
    expect(payload['proxyUserId']).toBeUndefined();
  });

  it('uses a custom expiration date and includes proxyUserId in the token', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const res = makeReply();
    const exp = new Date('2026-01-01T00:00:45.000Z');

    await setAuthCookie(res, 'refresh', 'user-456', {
      exp,
      proxyUserId: 'proxy-789',
    });

    expect(res.cookie).toHaveBeenCalledOnce();
    const [name, token, options] = vi.mocked(res.cookie).mock.calls[0]!;

    expect(name).toBe('refresh');
    expect(options).toEqual({
      httpOnly: true,
      secure: 'auto',
      sameSite: 'strict',
      path: '/auth',
      maxAge: 45,
    });

    const { payload } = await jose.jwtVerify(token, secret, {
      issuer: mockEnv.SELF_URL,
      audience: '/auth',
    });

    expect(payload['type']).toBe('refresh');
    expect(payload.sub).toBe('user-456');
    expect(payload['proxyUserId']).toBe('proxy-789');
  });

  it.each([
    ['access', '/api'],
    ['refresh', '/auth'],
    ['proxy', '/auth'],
    ['passphrase', '/'],
  ] as const)('clears the %s cookie using path %s', (type, path) => {
    const res = makeReply();

    clearAuthCookie(res, type);

    expect(res.clearCookie).toHaveBeenCalledWith(type, { path });
  });

  it('verifies a valid auth cookie and returns the parsed payload', async () => {
    const token = await issueToken('access', {
      payload: { proxyUserId: 'proxy-123' },
      subject: 'user-123',
    });

    await expect(
      verifyAuthCookie(makeRequest({ access: token }), 'access')
    ).resolves.toEqual({
      type: 'access',
      sub: 'user-123',
      proxyUserId: 'proxy-123',
    });
  });

  it('returns null when the auth cookie is missing', async () => {
    await expect(
      verifyAuthCookie(makeRequest({}), 'access')
    ).resolves.toBeNull();

    expect(loggerErrorMock).not.toHaveBeenCalled();
  });

  it('returns null when the payload fails schema validation', async () => {
    const token = await issueToken('access', {
      payload: { type: 123 },
    });

    await expect(
      verifyAuthCookie(makeRequest({ access: token }), 'access')
    ).resolves.toBeNull();
  });

  it('returns null when the token payload type does not match the expected type', async () => {
    const token = await issueToken('refresh', {
      subject: 'user-123',
    });

    await expect(
      verifyAuthCookie(makeRequest({ access: token }), 'access')
    ).resolves.toBeNull();
  });

  it('returns null when the token subject is an empty string', async () => {
    const token = await issueToken('access', {
      subject: '',
    });

    await expect(
      verifyAuthCookie(makeRequest({ access: token }), 'access')
    ).resolves.toBeNull();
  });

  it.each([
    [
      'expired token',
      () =>
        issueToken('access', {
          exp: Math.floor(Date.now() / 1000) - 10,
        }),
    ],
    [
      'token signed with a different secret',
      () =>
        issueToken('access', {
          signingKey: createSecretKey('different-secret', 'utf-8'),
        }),
    ],
    [
      'token with an invalid audience',
      () =>
        issueToken('access', {
          audience: '/wrong-path',
        }),
    ],
  ])(
    'returns null without logging for an expected JWT error: %s',
    async (_, factory) => {
      const token = await factory();

      await expect(
        verifyAuthCookie(makeRequest({ access: token }), 'access')
      ).resolves.toBeNull();

      expect(loggerErrorMock).not.toHaveBeenCalled();
    }
  );

  it('logs and returns null when jwtVerify throws an unexpected error', async () => {
    const token = await issueToken('access');
    const unexpectedError = new Error('unexpected jwtVerify failure');
    vi.resetModules();
    vi.doMock('jose', async importOriginal => {
      const actual = await importOriginal<typeof import('jose')>();
      return {
        ...actual,
        jwtVerify: vi.fn().mockRejectedValueOnce(unexpectedError),
      };
    });

    const { verifyAuthCookie: verifyAuthCookieWithMockedJose } =
      await import('./auth');

    await expect(
      verifyAuthCookieWithMockedJose(makeRequest({ access: token }), 'access')
    ).resolves.toBeNull();

    expect(loggerErrorMock).toHaveBeenCalledOnce();
    expect(loggerErrorMock).toHaveBeenCalledWith(
      unexpectedError,
      'JWT.verify Error'
    );

    vi.doUnmock('jose');
  });
});
