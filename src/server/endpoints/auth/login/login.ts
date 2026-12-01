// fhss-synced-file

import { RouteHandlerMethod } from 'fastify';
import { forceRelativeUri } from '../../../utils/urls/urls';
import { getEnv } from '../../../../env';
import {
  getAuthorizationRequest,
  setTransactionCookie,
} from '../../../services/system/oidc/oidc';

type Query = Partial<Record<string, string>>;
const loginEvent = {
  BASE: 'auth.login',
  STARTED: 'auth.login.started',
  SUCCEEDED: 'auth.login.succeeded',
  FAILED: 'auth.login.failed',
  PROXY: 'auth.login.proxy',
} as const;

/**
 * Handles user login requests by redirecting to the appropriate authentication endpoint.
 */
export const loginHandler: RouteHandlerMethod = async (req, res) => {
  const logger = req.log;
  logger.debug({
    eventName: loginEvent.STARTED,
    msg: 'Login request start',
    queryParams: req.query,
  });
  const { next_uri } = req.query as Query;

  try {
    const nextUri = forceRelativeUri(next_uri);

    if (
      !getEnv().OIDC_ISSUER_URL &&
      (getEnv().ENVIRONMENT === 'dev' || getEnv().ENVIRONMENT === 'staging')
    ) {
      logger.info({
        eventName: loginEvent.PROXY,
        msg: 'Redirect to proxy',
      });
      return await res.redirect(
        `/auth/proxy${nextUri ? `?next_uri=${encodeURIComponent(nextUri)}` : ''}`
      );
    }

    const { redirectUrl, code_verifier, state, nonce } =
      await getAuthorizationRequest();

    setTransactionCookie(res, code_verifier, state, nonce, nextUri);

    logger.info({
      eventName: loginEvent.SUCCEEDED,
      nextUri,
      authMethod: 'oidc',
      msg: 'Login Succeeded',
    });
    res.redirect(redirectUrl);
  } catch (err) {
    if (err instanceof Error) {
      logger.error({
        eventName: loginEvent.FAILED,
        msg: err.message,
        stack: err.stack,
        name: err.name,
        cause: err.cause,
      });
    } else {
      logger.error({
        eventName: loginEvent.FAILED,
        err,
      });
    }
    return res.redirect('/auth-error');
  }
};
