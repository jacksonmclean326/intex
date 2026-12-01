// fhss-synced-file

import { FastifyReply, FastifyRequest, RouteHandlerMethod } from 'fastify';
import { forceRelativeUri } from '../../../utils/urls/urls';
import { getEnv } from '../../../../env';
import {
  clearAuthCookie,
  setAuthCookie,
  verifyAuthCookie,
} from '../../../services/system/auth/auth';
import page from './passphrase.html?raw';

type Query = Partial<Record<string, string>>;

/**
 * Handles the staging passphrase page. The handler validates the submitted
 * passphrase or an existing passphrase cookie, refreshes the cookie on
 * success, and redirects to a sanitized `next_uri` when access is granted.
 */
export const passphraseHandler: RouteHandlerMethod = async (req, res) => {
  try {
    if (getEnv().ENVIRONMENT !== 'staging') {
      return await res.redirect('/404');
    }
    const { next_uri, answer } = req.query as Query;
    const nextUri = forceRelativeUri(next_uri);

    const psphRef = getEnv().PASSPHRASE;
    if (psphRef) {
      const cookie = await verifyAuthCookie(req, 'passphrase');
      if (cookie?.sub === psphRef || answer === psphRef) {
        await setAuthCookie(res, 'passphrase', psphRef);
      } else {
        clearAuthCookie(res, 'passphrase');
        return await res
          .type('text/html; charset=utf-8')
          .send(
            page.replace(
              /'INJECT ERROR_MESSAGE'/,
              answer ? '"Incorrect passphrase."' : 'null'
            )
          );
      }
    }

    return await res.redirect(nextUri ?? '/');
  } catch (err) {
    if (err instanceof Error) {
      req.log.error({
        eventName: 'auth.passphrase.failed',
        msg: err.message,
        stack: err.stack,
        name: err.name,
        cause: err.cause,
      });
    } else {
      req.log.error({
        eventName: 'auth.passphrase.failed',
        err,
      });
    }
    return await res.redirect('/auth-error');
  }
};

/**
 * Guards SSR routes behind the staging passphrase flow. Requests are allowed
 * through when the passphrase feature is disabled, the app is not running in
 * staging, or the request already carries a valid passphrase cookie.
 */
export async function passphraseMiddleware(
  req: FastifyRequest,
  res: FastifyReply
): Promise<boolean> {
  if (getEnv().ENVIRONMENT !== 'staging') return true;

  const psphRef = getEnv().PASSPHRASE;
  if (!psphRef) return true;

  const cookie = await verifyAuthCookie(req, 'passphrase');
  if (cookie?.sub === psphRef) return true;

  const queryParam =
    req.url !== '/' ? `?next_uri=${encodeURIComponent(req.url)}` : '';

  res.redirect(`/auth/passphrase${queryParam}`);
  return false;
}
