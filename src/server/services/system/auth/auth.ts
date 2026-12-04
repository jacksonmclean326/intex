// Verifies access tokens before protected server procedures run.
import { randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import type { JWTPayload } from 'jose';
import type { FastifyRequest } from 'fastify';
import { getAuthMode, getEnv } from '../../../../env';

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;
type VerifiedAccessToken = JWTPayload & { sub: string };
const devProxyIssuer = 'intex-dev-proxy';
const devProxyAudience = 'intex-api';
export const DEV_PROXY_TOKEN_LIFETIME_SECONDS = 60 * 60;
const devProxyKey = new Uint8Array(randomBytes(32));

export async function createDevProxyAccessToken(cognitoSub: string) {
  if (getAuthMode() !== 'dev-proxy') {
    throw new Error('Dev proxy authentication is not enabled');
  }

  return new SignJWT({
    auth_mode: 'dev-proxy',
    token_use: 'access',
    client_id: 'dev-proxy',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(devProxyIssuer)
    .setAudience(devProxyAudience)
    .setSubject(cognitoSub)
    .setIssuedAt()
    .setExpirationTime(`${DEV_PROXY_TOKEN_LIFETIME_SECONDS} seconds`)
    .sign(devProxyKey);
}

export async function verifyAccessToken(
  req: FastifyRequest
): Promise<VerifiedAccessToken | null> {
  const authorization = req.headers.authorization;
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;

  if (getAuthMode() === 'dev-proxy') {
    try {
      const { payload } = await jwtVerify(token, devProxyKey, {
        issuer: devProxyIssuer,
        audience: devProxyAudience,
      });
      if (
        payload['auth_mode'] !== 'dev-proxy' ||
        payload['token_use'] !== 'access' ||
        payload['client_id'] !== 'dev-proxy' ||
        !hasStringSubject(payload)
      ) {
        return null;
      }
      return payload;
    } catch {
      return null;
    }
  }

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
      !hasStringSubject(payload)
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function hasStringSubject(payload: JWTPayload): payload is VerifiedAccessToken {
  return typeof payload.sub === 'string';
}
