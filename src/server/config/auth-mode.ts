// Chooses the sign-in mode from the app’s environment settings.
export type AuthMode = 'cognito' | 'dev-proxy';

type AuthModeEnvironment = {
  ENVIRONMENT: 'dev' | 'staging' | 'prod' | 'ci';
  COGNITO_ISSUER_URL?: string;
  COGNITO_CLIENT_ID?: string;
  COGNITO_DOMAIN?: string;
  COGNITO_REDIRECT_URI?: string;
  COGNITO_LOGOUT_URI?: string;
};

function cognitoValues(env: AuthModeEnvironment) {
  return [
    env.COGNITO_ISSUER_URL,
    env.COGNITO_CLIENT_ID,
    env.COGNITO_DOMAIN,
    env.COGNITO_REDIRECT_URI,
    env.COGNITO_LOGOUT_URI,
  ];
}

export function isCognitoConfigValid(env: AuthModeEnvironment) {
  const values = cognitoValues(env);
  return (
    values.every(value => value === undefined) ||
    values.every(value => value !== undefined)
  );
}

export function getAuthMode(env: AuthModeEnvironment): AuthMode {
  return env.ENVIRONMENT === 'dev' &&
    cognitoValues(env).every(value => value === undefined)
    ? 'dev-proxy'
    : 'cognito';
}
