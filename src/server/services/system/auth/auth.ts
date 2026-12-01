// fhss-synced-file

import { createSecretKey, KeyObject } from 'crypto';
import { jwtVerify, SignJWT } from 'jose';
import { getEnv } from '../../../../env';
import { getBaseLogger } from '../../../utils/logger/logger';
import {
  AuthTokenPayload,
  authTokenPayloadSchema,
  Exp,
  isExpectedJwtError,
  tokenConfigMap,
  TokenType,
  toTimeSpan,
} from './auth.types';
import { FastifyReply, FastifyRequest } from 'fastify';

let _secret: KeyObject | undefined;
function getSecret() {
  _secret ??= createSecretKey(getEnv().JWT_SECRET, 'utf-8');
  return _secret;
}

type AuthCookieOpts = { exp?: Exp; proxyUserId?: string };
export async function setAuthCookie(
  res: FastifyReply,
  type: TokenType,
  subject: string,
  { exp, proxyUserId }: AuthCookieOpts = {}
) {
  const tcfg = tokenConfigMap[type];
  const timeSpan = toTimeSpan(exp, tcfg.getTimeSpan());

  const token = await new SignJWT({ type, proxyUserId })
    .setIssuer(getEnv().SELF_URL)
    .setSubject(subject)
    .setAudience(tcfg.path)
    .setExpirationTime(`${timeSpan} seconds`)
    .setIssuedAt()
    .setProtectedHeader({ alg: 'HS256' })
    .sign(getSecret());

  res.cookie(type, token, {
    httpOnly: true,
    secure: 'auto',
    sameSite: 'strict',
    path: tcfg.path,
    maxAge: timeSpan,
  });
}

export async function verifyAuthCookie(
  req: FastifyRequest,
  type: TokenType
): Promise<AuthTokenPayload | null> {
  try {
    const token = req.cookies[type];
    if (!token) return null;

    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: getEnv().SELF_URL,
      audience: tokenConfigMap[type].path,
    });

    const { data } = authTokenPayloadSchema.safeParse(payload);
    if (!data) return null;
    if (data.type !== type) return null;
    if (!data.sub) return null;

    return data;
  } catch (error) {
    if (!isExpectedJwtError(error)) {
      getBaseLogger().error(error, 'JWT.verify Error');
    }
    return null;
  }
}

export function clearAuthCookie(res: FastifyReply, type: TokenType) {
  res.clearCookie(type, {
    path: tokenConfigMap[type].path,
  });
}
