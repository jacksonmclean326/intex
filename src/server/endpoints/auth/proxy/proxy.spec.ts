// fhss-synced-file
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import pino from 'pino';
import { proxyHandler } from './proxy';
import { getEnv } from '../../../../env';
import db from '../../../../db';
import { userTable } from '../../../../db/schema/user';
import { forceRelativeUri } from '../../../utils/urls/urls';
import { getRoleHomePage } from '../../../../utils/home-page/get-role-home-page';
import { customOnLogin } from '../../../config/custom-on-login';
import {
  clearAuthCookie,
  setAuthCookie,
  verifyAuthCookie,
} from '../../../services/system/auth/auth';

vi.mock('../../../services/system/auth/auth', () => ({
  clearAuthCookie: vi.fn(),
  setAuthCookie: vi.fn(),
  verifyAuthCookie: vi.fn(),
}));

vi.mock('../../../../db', () => ({
  default: {
    select: vi.fn(),
  },
}));

vi.mock('../../../utils/urls/urls', () => ({
  forceRelativeUri: vi.fn(),
}));

vi.mock('../../../../utils/home-page/get-role-home-page', () => ({
  getRoleHomePage: vi.fn(),
}));

vi.mock('../../../config/custom-on-login', () => ({
  customOnLogin: vi.fn(),
}));

vi.mock('../../../../env', () => ({
  getEnv: vi.fn(),
}));

vi.mock('./proxy.html?raw', () => ({
  default:
    "<html><body><div id='users'>'INJECT USERS'</div><div id='next'>'INJECT NEXT_URI'</div></body></html>",
}));

const mockRequest = (query: Record<string, string | undefined>) =>
  ({
    query,
    cookies: {},
    log: pino({ level: 'silent' }),
  }) as unknown as FastifyRequest;

const mockReply = () =>
  ({
    redirect: vi.fn().mockResolvedValue(undefined),
    type: vi.fn().mockReturnThis(),
    send: vi.fn().mockResolvedValue(undefined),
  }) as unknown as FastifyReply;

const queryBuilders: {
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
}[] = [];

const mockDatabaseResults = (...results: unknown[]) => {
  let resultIndex = 0;
  queryBuilders.length = 0;

  vi.mocked(db.select).mockImplementation(() => {
    const result = results[resultIndex++];
    const query = {
      from: vi.fn(() => query),
      where: vi.fn(() => query),
      then: (
        resolve: (value: unknown) => unknown,
        reject: (reason: unknown) => unknown
      ) => Promise.resolve(result).then(resolve, reject),
    };
    queryBuilders.push(query);
    return query as never;
  });
};

describe('proxyHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryBuilders.length = 0;
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'dev',
    } as ReturnType<typeof getEnv>);
    vi.mocked(forceRelativeUri).mockReturnValue(undefined);
    vi.mocked(customOnLogin).mockResolvedValue(null);
    vi.mocked(getRoleHomePage).mockReturnValue('/home');
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);
    vi.mocked(setAuthCookie).mockResolvedValue(undefined);
  });

  it('prod: redirects /404 when net_id is missing', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'prod',
    } as ReturnType<typeof getEnv>);

    const req = mockRequest({});
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(res.redirect).toHaveBeenCalledWith('/404');
    expect(db.select).not.toHaveBeenCalled();
  });

  it('dev: shows helper page when net_id is missing', async () => {
    const users = [{ id: 'u1', netId: 'abc123' }];
    mockDatabaseResults(users);

    const req = mockRequest({});
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(res.redirect).not.toHaveBeenCalled();
    expect(db.select).toHaveBeenCalledOnce();
    expect(queryBuilders[0]?.from).toHaveBeenCalledWith(userTable);
    expect(res.type).toHaveBeenCalledWith('text/html; charset=utf-8');
    expect(res.send).toHaveBeenCalledWith(
      expect.stringContaining(JSON.stringify(users))
    );
  });

  it('prod: redirects /404 when requester is unauthenticated', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'prod',
    } as ReturnType<typeof getEnv>);
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);

    const req = mockRequest({ net_id: 'proxy1' });
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(res.redirect).toHaveBeenCalledWith('/404');
    expect(db.select).not.toHaveBeenCalled();
  });

  it('redirects /404 when proxy user is not found', async () => {
    mockDatabaseResults([]);

    const req = mockRequest({ net_id: 'missing' });
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(db.select).toHaveBeenCalledOnce();
    expect(queryBuilders[0]?.from).toHaveBeenCalledWith(userTable);
    expect(queryBuilders[0]?.where).toHaveBeenCalledOnce();
    expect(res.redirect).toHaveBeenCalledWith('/404');
  });

  it('success: prefers sanitized next_uri over role home page', async () => {
    vi.mocked(verifyAuthCookie).mockResolvedValue({
      sub: 'requester-id',
    } as Awaited<ReturnType<typeof verifyAuthCookie>>);
    mockDatabaseResults(
      [{ id: 'requester-id' }],
      [{ id: 'proxy-id', roles: ['user'] }]
    );
    vi.mocked(forceRelativeUri).mockReturnValue('/next');
    vi.mocked(getRoleHomePage).mockReturnValue('/home');

    const req = mockRequest({ net_id: 'proxy1', next_uri: '/next' });
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(clearAuthCookie).toHaveBeenCalledWith(res, 'refresh');
    expect(setAuthCookie).toHaveBeenCalledWith(res, 'access', 'proxy-id', {
      proxyUserId: 'requester-id',
    });
    expect(setAuthCookie).toHaveBeenCalledWith(res, 'refresh', 'proxy-id');
    expect(res.redirect).toHaveBeenCalledWith('/next');
  });

  it('success: falls back to role home page when next_uri absent', async () => {
    vi.mocked(verifyAuthCookie).mockResolvedValue({
      sub: 'requester-id',
    } as Awaited<ReturnType<typeof verifyAuthCookie>>);
    mockDatabaseResults(
      [{ id: 'requester-id' }],
      [{ id: 'proxy-id', roles: ['user'] }]
    );
    vi.mocked(forceRelativeUri).mockReturnValue(undefined);
    vi.mocked(getRoleHomePage).mockReturnValue('/home');

    const req = mockRequest({ net_id: 'proxy1' });
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(res.redirect).toHaveBeenCalledWith('/home');
  });

  it('success: redirects to "/" when neither next_uri nor role home page is available', async () => {
    vi.mocked(verifyAuthCookie).mockResolvedValue({
      sub: 'requester-id',
    } as Awaited<ReturnType<typeof verifyAuthCookie>>);
    mockDatabaseResults(
      [{ id: 'requester-id' }],
      [{ id: 'proxy-id', roles: ['user'] }]
    );
    vi.mocked(forceRelativeUri).mockReturnValue(undefined);
    vi.mocked(getRoleHomePage).mockReturnValue(undefined);

    const req = mockRequest({ net_id: 'proxy1' });
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(res.redirect).toHaveBeenCalledWith('/');
  });

  it('dev: skips permission checks when net_id present and logs in proxy user', async () => {
    vi.mocked(verifyAuthCookie).mockResolvedValue({
      sub: 'requester-id',
    } as Awaited<ReturnType<typeof verifyAuthCookie>>);
    mockDatabaseResults(
      [{ id: 'requester-id' }],
      [{ id: 'proxy-id', roles: ['user'] }]
    );

    const req = mockRequest({ net_id: 'proxy1' });
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(setAuthCookie).toHaveBeenCalledWith(res, 'access', 'proxy-id', {
      proxyUserId: 'requester-id',
    });
    expect(setAuthCookie).toHaveBeenCalledWith(res, 'refresh', 'proxy-id');
  });

  it('error path: redirects /auth-error when an exception occurs', async () => {
    mockDatabaseResults(Promise.reject(new Error('boom')));

    const req = mockRequest({});
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(res.redirect).toHaveBeenCalledWith('/auth-error');
  });

  it('prod: allows proxying when the requester has an active proxy grant', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'prod',
    } as ReturnType<typeof getEnv>);
    vi.mocked(verifyAuthCookie).mockResolvedValue({
      sub: 'requester-id',
    } as Awaited<ReturnType<typeof verifyAuthCookie>>);
    const canProxyUntil = new Date(Date.now() + 60_000);
    mockDatabaseResults(
      [{ id: 'requester-id', canProxyUntil }],
      [{ id: 'proxy-id', roles: ['admin'] }]
    );

    const req = mockRequest({ net_id: 'proxy1' });
    const res = mockReply();

    await proxyHandler.call({} as any, req, res);

    expect(setAuthCookie).toHaveBeenCalledWith(res, 'access', 'proxy-id', {
      proxyUserId: 'requester-id',
    });
    expect(setAuthCookie).toHaveBeenCalledWith(res, 'proxy', 'proxy-id', {
      proxyUserId: 'requester-id',
      exp: canProxyUntil,
    });
    expect(res.redirect).toHaveBeenCalledWith('/home');
  });
});
