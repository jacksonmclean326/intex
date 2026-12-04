// These checks cover access token verification and its failure cases.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyRequest } from 'fastify';
import { getAuthMode, getEnv, type Env } from '../../../../env';
import { createDevProxyAccessToken, verifyAccessToken } from './auth';

vi.mock('../../../../env', () => ({
  getAuthMode: vi.fn(),
  getEnv: vi.fn(),
}));

describe('dev proxy access tokens', () => {
  beforeEach(() => {
    vi.mocked(getAuthMode).mockReturnValue('dev-proxy');
    vi.mocked(getEnv).mockReturnValue({
      APP_NAME: 'test',
      ENVIRONMENT: 'dev',
      SELF_URL: 'http://localhost:4200',
      NG_ALLOWED_HOSTS: 'localhost',
      PORT: 4000,
      COGNITO_ISSUER_URL: undefined,
      COGNITO_CLIENT_ID: undefined,
      COGNITO_DOMAIN: undefined,
      COGNITO_REDIRECT_URI: undefined,
      COGNITO_LOGOUT_URI: undefined,
      PASSPHRASE: undefined,
      PASSPHRASE_TOKEN_TIMESPAN_SECONDS: 604800,
    } satisfies Env);
  });

  it('verifies a dev proxy token only in dev proxy mode', async () => {
    const token = await createDevProxyAccessToken('local-cognito-sub');
    const request = {
      headers: { authorization: `Bearer ${token}` },
    } as unknown as FastifyRequest;

    await expect(verifyAccessToken(request)).resolves.toMatchObject({
      auth_mode: 'dev-proxy',
      sub: 'local-cognito-sub',
    });

    vi.mocked(getAuthMode).mockReturnValue('cognito');
    await expect(verifyAccessToken(request)).resolves.toBeNull();
  });

  it('refuses to issue a dev proxy token outside dev proxy mode', async () => {
    vi.mocked(getAuthMode).mockReturnValue('cognito');

    await expect(
      createDevProxyAccessToken('local-cognito-sub')
    ).rejects.toThrow('Dev proxy authentication is not enabled');
  });
});
