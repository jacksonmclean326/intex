// These checks cover how environment settings select the sign-in mode.
import { describe, expect, it } from 'vitest';
import { getAuthMode, isCognitoConfigValid } from './auth-mode';

describe('getAuthMode', () => {
  const noCognito = {
    COGNITO_ISSUER_URL: undefined,
    COGNITO_CLIENT_ID: undefined,
    COGNITO_DOMAIN: undefined,
    COGNITO_REDIRECT_URI: undefined,
    COGNITO_LOGOUT_URI: undefined,
  };

  it('uses the dev proxy only in dev when Cognito is entirely unconfigured', () => {
    expect(getAuthMode({ ...noCognito, ENVIRONMENT: 'dev' })).toBe('dev-proxy');
    expect(getAuthMode({ ...noCognito, ENVIRONMENT: 'staging' })).toBe(
      'cognito'
    );
  });

  it('uses Cognito when its configuration is present', () => {
    expect(
      getAuthMode({
        ENVIRONMENT: 'dev',
        COGNITO_ISSUER_URL: 'https://cognito.example.test/pool',
        COGNITO_CLIENT_ID: 'dev-client',
        COGNITO_DOMAIN: 'https://login.example.test',
        COGNITO_REDIRECT_URI: 'http://localhost:4200/auth/callback',
        COGNITO_LOGOUT_URI: 'http://localhost:4200/',
      })
    ).toBe('cognito');
  });

  it('rejects partially configured Cognito settings', () => {
    expect(
      isCognitoConfigValid({
        ENVIRONMENT: 'dev',
        COGNITO_CLIENT_ID: 'dev-client',
      })
    ).toBe(false);
  });
});
