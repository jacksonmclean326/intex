// fhss-synced-file
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { logoutHandler } from './logout';
import { getEnv } from '../../../../env';
import {
  clearAuthCookie,
  setAuthCookie,
  verifyAuthCookie,
} from '../../../services/system/auth/auth';
import pino from 'pino';

vi.mock('../../../services/system/auth/auth', () => ({
  clearAuthCookie: vi.fn(),
  setAuthCookie: vi.fn(),
  verifyAuthCookie: vi.fn(),
}));

vi.mock('../../../../env', () => ({
  getEnv: vi.fn(),
}));

const mockRequest = () =>
  ({
    cookies: {},
    log: pino({ level: 'silent' }),
  }) as unknown as FastifyRequest;

const mockReply = () =>
  ({
    redirect: vi.fn().mockResolvedValue(undefined),
  }) as unknown as FastifyReply;

describe('logoutHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'dev',
    } as ReturnType<typeof getEnv>);
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);
    vi.mocked(setAuthCookie).mockResolvedValue(undefined);
  });

  it('clears cookies and redirects to "/" on success', async () => {
    const req = mockRequest();
    const res = mockReply();

    await logoutHandler.call({} as any, req, res);

    expect(clearAuthCookie).toHaveBeenCalledWith(res, 'access');
    expect(clearAuthCookie).toHaveBeenCalledWith(res, 'refresh');
    expect(clearAuthCookie).toHaveBeenCalledWith(res, 'proxy');
    expect(res.redirect).toHaveBeenCalledWith('/');
  });

  it('redirects to CAS logout in prod', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'prod',
    } as ReturnType<typeof getEnv>);

    const req = mockRequest();
    const res = mockReply();

    await logoutHandler.call({} as any, req, res);

    expect(res.redirect).toHaveBeenCalledWith('https://cas.byu.edu/cas/logout');
  });

  it('restores the original user when a proxy cookie includes proxyUserId', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'prod',
    } as ReturnType<typeof getEnv>);
    vi.mocked(verifyAuthCookie).mockResolvedValue({
      sub: 'proxied-user',
      type: 'proxy',
      proxyUserId: 'original-user',
    } as any);

    const req = mockRequest();
    const res = mockReply();

    await logoutHandler.call({} as any, req, res);

    expect(setAuthCookie).toHaveBeenCalledWith(res, 'access', 'original-user');
    expect(setAuthCookie).toHaveBeenCalledWith(res, 'refresh', 'original-user');
    expect(clearAuthCookie).toHaveBeenCalledWith(res, 'proxy');
    expect(res.redirect).toHaveBeenCalledWith('/');
  });
});
