// fhss-synced-file

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import pino from 'pino';
import { passphraseHandler, passphraseMiddleware } from './passphrase';
import { getEnv } from '../../../../env';
import { forceRelativeUri } from '../../../utils/urls/urls';
import {
  clearAuthCookie,
  setAuthCookie,
  verifyAuthCookie,
} from '../../../services/system/auth/auth';

vi.mock('../../../../env', () => ({
  getEnv: vi.fn(),
}));

vi.mock('../../../utils/urls/urls', () => ({
  forceRelativeUri: vi.fn(),
}));

vi.mock('../../../services/system/auth/auth', () => ({
  clearAuthCookie: vi.fn(),
  setAuthCookie: vi.fn(),
  verifyAuthCookie: vi.fn(),
}));

vi.mock('./passphrase.html?raw', () => ({
  default:
    "<html><body><div id='error'>'INJECT ERROR_MESSAGE'</div></body></html>",
}));

const mockRequest = (
  query: Record<string, string | undefined> = {},
  extras: Partial<FastifyRequest> = {}
) =>
  ({
    query,
    url: '/dashboard',
    cookies: {},
    log: pino({ level: 'silent' }),
    ...extras,
  }) as unknown as FastifyRequest;

const mockReply = () =>
  ({
    redirect: vi.fn().mockResolvedValue(undefined),
    type: vi.fn().mockReturnThis(),
    send: vi.fn().mockResolvedValue(undefined),
  }) as unknown as FastifyReply;

describe('passphraseHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'staging',
      PASSPHRASE: 'open-sesame',
    } as ReturnType<typeof getEnv>);
    vi.mocked(forceRelativeUri).mockReturnValue(undefined);
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);
    vi.mocked(setAuthCookie).mockResolvedValue(undefined);
  });

  it('redirects to /404 outside staging', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'prod',
      PASSPHRASE: 'open-sesame',
    } as ReturnType<typeof getEnv>);

    const req = mockRequest();
    const res = mockReply();

    await passphraseHandler.call({} as any, req, res);

    expect(res.redirect).toHaveBeenCalledWith('/404');
    expect(verifyAuthCookie).not.toHaveBeenCalled();
  });

  it('redirects to sanitized next_uri when the feature is disabled', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'staging',
      PASSPHRASE: '',
    } as ReturnType<typeof getEnv>);
    vi.mocked(forceRelativeUri).mockReturnValue('/reports');

    const req = mockRequest({ next_uri: 'reports' });
    const res = mockReply();

    await passphraseHandler.call({} as any, req, res);

    expect(forceRelativeUri).toHaveBeenCalledWith('reports');
    expect(verifyAuthCookie).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith('/reports');
  });

  it('accepts a correct answer, sets the passphrase cookie, and redirects', async () => {
    vi.mocked(forceRelativeUri).mockReturnValue('/next');

    const req = mockRequest({
      next_uri: '/next',
      answer: 'open-sesame',
    });
    const res = mockReply();

    await passphraseHandler.call({} as any, req, res);

    expect(verifyAuthCookie).toHaveBeenCalledWith(req, 'passphrase');
    expect(setAuthCookie).toHaveBeenCalledWith(
      res,
      'passphrase',
      'open-sesame'
    );
    expect(clearAuthCookie).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith('/next');
  });

  it('reuses a valid passphrase cookie and refreshes it', async () => {
    vi.mocked(verifyAuthCookie).mockResolvedValue({
      sub: 'open-sesame',
      type: 'passphrase',
    } as any);

    const req = mockRequest();
    const res = mockReply();

    await passphraseHandler.call({} as any, req, res);

    expect(setAuthCookie).toHaveBeenCalledWith(
      res,
      'passphrase',
      'open-sesame'
    );
    expect(res.redirect).toHaveBeenCalledWith('/');
  });

  it('renders the page with an incorrect-passphrase error when the answer is wrong', async () => {
    const req = mockRequest({ answer: 'wrong' });
    const res = mockReply();

    await passphraseHandler.call({} as any, req, res);

    expect(clearAuthCookie).toHaveBeenCalledWith(res, 'passphrase');
    expect(res.type).toHaveBeenCalledWith('text/html; charset=utf-8');
    expect(res.send).toHaveBeenCalledWith(
      expect.stringContaining('"Incorrect passphrase."')
    );
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it('renders the page without an error message when no answer is provided', async () => {
    const req = mockRequest();
    const res = mockReply();

    await passphraseHandler.call({} as any, req, res);

    expect(clearAuthCookie).toHaveBeenCalledWith(res, 'passphrase');
    expect(res.send).toHaveBeenCalledWith(expect.stringContaining('null'));
    expect(res.send).not.toHaveBeenCalledWith(
      expect.stringContaining('"Incorrect passphrase."')
    );
  });

  it('redirects to /auth-error when verification throws', async () => {
    vi.mocked(verifyAuthCookie).mockRejectedValue(new Error('boom'));

    const req = mockRequest();
    const res = mockReply();

    await passphraseHandler.call({} as any, req, res);

    expect(res.redirect).toHaveBeenCalledWith('/auth-error');
  });
});

describe('passphraseMiddleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'staging',
      PASSPHRASE: 'open-sesame',
    } as ReturnType<typeof getEnv>);
    vi.mocked(verifyAuthCookie).mockResolvedValue(null);
  });

  it('allows requests through outside staging', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'dev',
      PASSPHRASE: 'open-sesame',
    } as ReturnType<typeof getEnv>);

    const req = mockRequest();
    const res = mockReply();

    await expect(passphraseMiddleware(req, res)).resolves.toBe(true);

    expect(verifyAuthCookie).not.toHaveBeenCalled();
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it('allows requests through when the passphrase feature is disabled', async () => {
    vi.mocked(getEnv).mockReturnValue({
      ENVIRONMENT: 'staging',
      PASSPHRASE: '',
    } as ReturnType<typeof getEnv>);

    const req = mockRequest();
    const res = mockReply();

    await expect(passphraseMiddleware(req, res)).resolves.toBe(true);

    expect(verifyAuthCookie).not.toHaveBeenCalled();
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it('allows requests through when the passphrase cookie matches', async () => {
    vi.mocked(verifyAuthCookie).mockResolvedValue({
      sub: 'open-sesame',
      type: 'passphrase',
    } as any);

    const req = mockRequest();
    const res = mockReply();

    await expect(passphraseMiddleware(req, res)).resolves.toBe(true);

    expect(verifyAuthCookie).toHaveBeenCalledWith(req, 'passphrase');
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it('redirects to the passphrase page with next_uri when access is not granted', async () => {
    const req = mockRequest({}, { url: '/dashboard?tab=alpha' as any });
    const res = mockReply();

    await expect(passphraseMiddleware(req, res)).resolves.toBe(false);

    expect(res.redirect).toHaveBeenCalledWith(
      '/auth/passphrase?next_uri=%2Fdashboard%3Ftab%3Dalpha'
    );
  });

  it('redirects to the passphrase page without next_uri for the root path', async () => {
    const req = mockRequest({}, { url: '/' as any });
    const res = mockReply();

    await expect(passphraseMiddleware(req, res)).resolves.toBe(false);

    expect(res.redirect).toHaveBeenCalledWith('/auth/passphrase');
  });
});
