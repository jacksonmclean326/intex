import * as client from 'openid-client';
import { getEnv } from '../../../../env';
import { getBaseLogger } from '../../../utils/logger/logger';
import { FastifyReply, FastifyRequest } from 'fastify';
import z from 'zod';

const OIDC_TRANSACTION_COOKIE = 'oidc_txn';
const OIDC_CALLBACK_PATH = '/auth/callback';

let config: client.Configuration | undefined = undefined;

async function getConfig(): Promise<client.Configuration> {
  const issuerUrl = getEnv().OIDC_ISSUER_URL;
  const clientId = getEnv().OIDC_CLIENT_ID;
  const clientSecret = getEnv().OIDC_CLIENT_SECRET;

  if (!issuerUrl || !clientId || !clientSecret)
    throw new Error('OIDC not defined');

  config ??= await client.discovery(new URL(issuerUrl), clientId, clientSecret);
  return config;
}

export async function getAuthorizationRequest() {
  const config = await getConfig();

  const code_verifier = client.randomPKCECodeVerifier();
  const code_challenge = await client.calculatePKCECodeChallenge(code_verifier);
  const state = client.randomState();
  const nonce = client.randomNonce();

  const url = client.buildAuthorizationUrl(config, {
    redirect_uri: `${getEnv().SELF_URL}${OIDC_CALLBACK_PATH}`,
    scope: 'openid profile',
    code_challenge,
    code_challenge_method: 'S256',
    state,
    nonce,
  });

  return { redirectUrl: url.href, code_verifier, state, nonce };
}

export function setTransactionCookie(
  res: FastifyReply,
  code_verifier: string,
  state: string,
  nonce: string,
  next?: string
) {
  res.cookie(
    OIDC_TRANSACTION_COOKIE,
    JSON.stringify({ code_verifier, state, nonce, next }),
    {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: OIDC_CALLBACK_PATH,
      maxAge: 5 * 60 * 1000,
    }
  );
}

export function getTransactionCookie(req: FastifyRequest, res: FastifyReply) {
  const raw = req.cookies[OIDC_TRANSACTION_COOKIE];
  if (!raw) throw new Error('Missing OIDC transaction cookie');

  res.clearCookie(OIDC_TRANSACTION_COOKIE);

  return z
    .object({
      code_verifier: z.string(),
      state: z.string(),
      nonce: z.string(),
      next: z.string().optional(),
    })
    .parse(JSON.parse(raw));
}

export async function verifyResponse(
  currentUrl: URL,
  transaction: { code_verifier: string; state: string; nonce: string }
): Promise<string> {
  const log = getBaseLogger();
  const config = await getConfig();

  const tokens = await client.authorizationCodeGrant(config, currentUrl, {
    pkceCodeVerifier: transaction.code_verifier,
    expectedState: transaction.state,
    expectedNonce: transaction.nonce,
  });

  const claims = tokens.claims();
  log.info(claims, 'OIDC claims');
  if (!claims) throw new Error('No claims in ID token');

  const byuId = claims['byu_id'] as string | undefined;
  if (!byuId) throw new Error('No BYUID found in OIDC claims');
  return byuId;
}
