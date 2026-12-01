// fhss-synced-file
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import pino from 'pino';
import { sessionHandler } from './session';
import db from '../../../../db';
import { userTable } from '../../../../db/schema/user';
import { verifyAuthCookie } from '../../../services/system/auth/auth';
import { effectivePermissions } from '../../../services/system/permission/permission';

vi.mock('../../../../db', () => ({
  default: {
    select: vi.fn(),
  },
}));

vi.mock('../../../services/system/auth/auth', () => ({
  verifyAuthCookie: vi.fn(),
}));

vi.mock('../../../services/system/permission/permission', () => ({
  effectivePermissions: vi.fn(),
}));

const mockRequest = () =>
  ({
    log: pino({ level: 'silent' }),
  }) as unknown as FastifyRequest;

const mockReply = () => {
  const reply = {
    code: vi.fn(),
    send: vi.fn(),
  } as unknown as FastifyReply;

  vi.mocked(reply.code).mockReturnValue(reply);

  return reply;
};

const mockUserQuery = (users: unknown[]) => {
  const query = {
    from: vi.fn(() => query),
    where: vi.fn(() => query),
    then: (
      resolve: (value: unknown) => unknown,
      reject: (reason: unknown) => unknown
    ) => Promise.resolve(users).then(resolve, reject),
  };

  vi.mocked(db.select).mockReturnValue(query as never);
  return query;
};

describe('sessionHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);
  });

  it('returns null when the refresh cookie is missing', async () => {
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);

    const req = mockRequest();
    const res = mockReply();

    await expect(sessionHandler.call({} as any, req, res)).resolves.toBeNull();

    expect(verifyAuthCookie).toHaveBeenCalledWith(req, 'refresh');
    expect(verifyAuthCookie).toHaveBeenCalledWith(req, 'proxy');
    expect(db.select).not.toHaveBeenCalled();
    expect(effectivePermissions).not.toHaveBeenCalled();
  });

  it('returns null when the refresh cookie is invalid', async () => {
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);

    const req = mockRequest();
    const res = mockReply();

    await expect(sessionHandler.call({} as any, req, res)).resolves.toBeNull();

    expect(verifyAuthCookie).toHaveBeenCalledWith(req, 'refresh');
    expect(verifyAuthCookie).toHaveBeenCalledWith(req, 'proxy');
    expect(db.select).not.toHaveBeenCalled();
    expect(effectivePermissions).not.toHaveBeenCalled();
  });

  it('returns null when the user lookup misses', async () => {
    vi.mocked(verifyAuthCookie).mockImplementation(async (_req, type) =>
      type === 'refresh' ? ({ sub: 'user-123' } as never) : null
    );
    const query = mockUserQuery([]);

    const req = mockRequest();
    const res = mockReply();

    await expect(sessionHandler.call({} as any, req, res)).resolves.toBeNull();

    expect(db.select).toHaveBeenCalledOnce();
    expect(query.from).toHaveBeenCalledWith(userTable);
    expect(query.where).toHaveBeenCalledOnce();
    expect(effectivePermissions).not.toHaveBeenCalled();
  });

  it('returns the session payload with effective permissions converted to an array', async () => {
    const user = {
      id: 'user-123',
      netId: 'abc123',
      preferredFirstName: 'Taylor',
      preferredLastName: 'User',
      accountType: 'Student',
      roles: ['admin'],
      permissions: ['do_stuff'],
    };

    vi.mocked(verifyAuthCookie).mockImplementation(async (_req, type) =>
      type === 'refresh' ? ({ sub: user.id } as never) : null
    );
    const query = mockUserQuery([user]);
    vi.mocked(effectivePermissions).mockReturnValue(
      new Set(['do_stuff'])
    );

    const req = mockRequest();
    const res = mockReply();

    await expect(sessionHandler.call({} as any, req, res)).resolves.toEqual({
      id: user.id,
      netId: user.netId,
      preferredFirstName: user.preferredFirstName,
      preferredLastName: user.preferredLastName,
      accountType: user.accountType,
      roles: user.roles,
      effectivePermissions: ['do_stuff'],
    });

    expect(query.where).toHaveBeenCalledOnce();
    expect(effectivePermissions).toHaveBeenCalledWith(
      user.roles,
      user.permissions
    );
  });

  it('uses the proxy cookie when the refresh cookie is missing', async () => {
    const user = {
      id: 'proxy-user',
      netId: 'abc123',
      preferredFirstName: 'Taylor',
      preferredLastName: 'User',
      accountType: 'Student',
      roles: [],
      permissions: [],
    };

    vi.mocked(verifyAuthCookie).mockImplementation(async (_req, type) =>
      type === 'proxy' ? ({ sub: user.id } as never) : null
    );
    mockUserQuery([user]);
    vi.mocked(effectivePermissions).mockReturnValue(new Set());

    const req = mockRequest();
    const res = mockReply();

    await expect(sessionHandler.call({} as any, req, res)).resolves.toMatchObject({
      id: user.id,
      accountType: user.accountType,
    });

    expect(verifyAuthCookie).toHaveBeenCalledWith(req, 'proxy');
    expect(verifyAuthCookie).toHaveBeenCalledWith(req, 'refresh');
    expect(db.select).toHaveBeenCalledOnce();
  });

  it('returns a 500 response when an Error is thrown', async () => {
    vi.mocked(verifyAuthCookie).mockRejectedValue(new Error('boom'));

    const req = mockRequest();
    const res = mockReply();

    await sessionHandler.call({} as any, req, res);

    expect(res.code).toHaveBeenCalledWith(500);
    expect(res.send).toHaveBeenCalledWith({ code: 'INTERNAL_SERVER_ERROR' });
  });

  it('returns a 500 response when a non-Error value is thrown', async () => {
    vi.mocked(verifyAuthCookie).mockRejectedValue('boom');

    const req = mockRequest();
    const res = mockReply();

    await sessionHandler.call({} as any, req, res);

    expect(res.code).toHaveBeenCalledWith(500);
    expect(res.send).toHaveBeenCalledWith({ code: 'INTERNAL_SERVER_ERROR' });
  });
});
