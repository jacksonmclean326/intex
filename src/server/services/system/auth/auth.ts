import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { FastifyRequest } from 'fastify';
import { getEnv } from '../../../../env';

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

export async function verifyAccessToken(req: FastifyRequest) {
  const authorization = req.headers.authorization;
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;

  const { COGNITO_ISSUER_URL, COGNITO_CLIENT_ID } = getEnv();
  if (!COGNITO_ISSUER_URL || !COGNITO_CLIENT_ID) return null;

  jwks ??= createRemoteJWKSet(
    new URL(`${COGNITO_ISSUER_URL.replace(/\/$/, '')}/.well-known/jwks.json`)
  );

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: COGNITO_ISSUER_URL,
    });
    if (
      payload['token_use'] !== 'access' ||
      payload['client_id'] !== COGNITO_CLIENT_ID ||
      typeof payload.sub !== 'string'
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
