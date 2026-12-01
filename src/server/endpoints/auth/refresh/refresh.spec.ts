// fhss-synced-file
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { refreshHandler } from './refresh';
import {
  setAuthCookie,
  verifyAuthCookie,
} from '../../../services/system/auth/auth';

vi.mock('../../../services/system/auth/auth', () => ({
  setAuthCookie: vi.fn(),
  verifyAuthCookie: vi.fn(),
}));

const mockRequest = () =>
  ({
    cookies: {},
    log: {
      debug: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
    },
  }) as unknown as FastifyRequest;

const mockReply = () => {
  const reply = {
    code: vi.fn(),
    send: vi.fn().mockResolvedValue(undefined),
  } as unknown as FastifyReply & {
    code: ReturnType<typeof vi.fn>;
    send: ReturnType<typeof vi.fn>;
  };

  reply.code.mockReturnValue(reply);

  return reply;
};

describe('refreshHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setAuthCookie).mockResolvedValue(undefined);
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);
  });

  it('returns 204 and refreshes access and refresh cookies when refresh cookie is valid', async () => {
    const req = mockRequest();
    const res = mockReply();

    vi.mocked(verifyAuthCookie)
      .mockResolvedValueOnce({ sub: 'user-1', type: 'refresh' } as any)
      .mockResolvedValueOnce(null);

    await refreshHandler.call({} as any, req, res);

    expect(verifyAuthCookie).toHaveBeenNthCalledWith(1, req, 'refresh');
    expect(verifyAuthCookie).toHaveBeenNthCalledWith(2, req, 'proxy');
    expect(setAuthCookie).toHaveBeenNthCalledWith(1, res, 'access', 'user-1');
    expect(setAuthCookie).toHaveBeenNthCalledWith(2, res, 'refresh', 'user-1');
    expect(res.code).toHaveBeenCalledWith(204);
    expect(res.send).toHaveBeenCalledWith();
  });

  it('returns 204 and issues an access cookie with proxyUserId when proxy cookie is valid', async () => {
    const req = mockRequest();
    const res = mockReply();

    vi.mocked(verifyAuthCookie)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        sub: 'proxy-requester',
        type: 'proxy',
        proxyUserId: 'proxy-user-1',
      } as any);

    await refreshHandler.call({} as any, req, res);

    expect(setAuthCookie).toHaveBeenCalledTimes(1);
    expect(setAuthCookie).toHaveBeenCalledWith(
      res,
      'access',
      'proxy-requester',
      {
        proxyUserId: 'proxy-user-1',
      }
    );
    expect(res.code).toHaveBeenCalledWith(204);
    expect(res.send).toHaveBeenCalledWith();
  });

  it('returns 401 when neither refresh nor proxy authentication works', async () => {
    const req = mockRequest();
    const res = mockReply();

    await refreshHandler.call({} as any, req, res);

    expect(setAuthCookie).not.toHaveBeenCalled();
    expect(res.code).toHaveBeenCalledWith(401);
    expect(res.send).toHaveBeenCalledWith({
      code: 'UNAUTHORIZED',
      message: 'INVALID_REFRESH_TOKEN',
    });
  });

  it('returns 500 and logs structured Error details when an Error is thrown', async () => {
    const req = mockRequest();
    const res = mockReply();
    const error = new Error('boom');

    vi.mocked(verifyAuthCookie).mockRejectedValueOnce(error);

    await refreshHandler.call({} as any, req, res);

    expect(req.log.error).toHaveBeenCalledWith({
      eventName: 'auth.refresh.failed',
      msg: 'boom',
      stack: error.stack,
      name: 'Error',
      cause: undefined,
    });
    expect(res.code).toHaveBeenCalledWith(500);
    expect(res.send).toHaveBeenCalledWith({
      code: 'INTERNAL_SERVER_ERROR',
    });
  });

  it('returns 500 and logs the raw thrown value when a non-Error is thrown', async () => {
    const req = mockRequest();
    const res = mockReply();

    vi.mocked(verifyAuthCookie).mockRejectedValueOnce('boom');

    await refreshHandler.call({} as any, req, res);

    expect(req.log.error).toHaveBeenCalledWith({
      eventName: 'auth.refresh.failed',
      err: 'boom',
    });
    expect(res.code).toHaveBeenCalledWith(500);
    expect(res.send).toHaveBeenCalledWith({
      code: 'INTERNAL_SERVER_ERROR',
    });
  });
});
