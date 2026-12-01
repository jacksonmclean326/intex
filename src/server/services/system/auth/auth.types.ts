// fhss-synced-file

import z from 'zod';
import { getEnv } from '../../../../env';
import {
  JWTExpired,
  JWTInvalid,
  JWTClaimValidationFailed,
  JWSInvalid,
  JWSSignatureVerificationFailed,
} from 'jose/errors';

export type AuthTokenPayload = z.infer<typeof authTokenPayloadSchema>;
export const authTokenPayloadSchema = z.object({
  type: z.string(),
  sub: z.string(),
  proxyUserId: z.string().optional(),
});

export type TokenType = 'access' | 'refresh' | 'proxy' | 'passphrase';
type TokenConfig = {
  getTimeSpan: () => number;
  path: string;
};

export const tokenConfigMap: Record<TokenType, TokenConfig> = {
  access: {
    getTimeSpan: () => getEnv().ACCESS_TOKEN_TIMESPAN_SECONDS,
    path: '/api',
  },
  refresh: {
    getTimeSpan: () => getEnv().REFRESH_TOKEN_TIMESPAN_SECONDS,
    path: '/auth',
  },
  proxy: {
    getTimeSpan: () => getEnv().ACCESS_TOKEN_TIMESPAN_SECONDS,
    path: '/auth',
  },
  passphrase: {
    getTimeSpan: () => getEnv().PASSPHRASE_TOKEN_TIMESPAN_SECONDS,
    path: '/',
  },
};

export function isExpectedJwtError(err: unknown): boolean {
  return (
    err instanceof JWTExpired ||
    err instanceof JWTInvalid ||
    err instanceof JWTClaimValidationFailed ||
    err instanceof JWSInvalid ||
    err instanceof JWSSignatureVerificationFailed
  );
}

export type Exp = Date | number | undefined | null;
/**
 * Parses the input into a usable timespan
 * @param exp the input
 * @param defaultValue The default value
 * @returns The timespan in seconds
 */
export function toTimeSpan(exp: Exp, defaultValue: number): number {
  if (!exp) return defaultValue;
  if (typeof exp === 'number') return exp;
  return Math.floor((exp.valueOf() - Date.now()) / 1000);
}
