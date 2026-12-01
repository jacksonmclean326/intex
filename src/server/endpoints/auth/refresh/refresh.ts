// fhss-synced-file

import { RouteHandlerMethod } from 'fastify';
import {
  setAuthCookie,
  verifyAuthCookie,
} from '../../../services/system/auth/auth';

/**
 * Handles user login requests by redirecting to the appropriate authentication endpoint.
 */
export const refreshHandler: RouteHandlerMethod = async (req, res) => {
  try {
    const refreshCookie = await verifyAuthCookie(req, 'refresh');
    const proxyCookie = await verifyAuthCookie(req, 'proxy');

    if (refreshCookie) {
      await setAuthCookie(res, 'access', refreshCookie.sub);
      await setAuthCookie(res, 'refresh', refreshCookie.sub);
    } else if (proxyCookie?.proxyUserId) {
      await setAuthCookie(res, 'access', proxyCookie.sub, {
        proxyUserId: proxyCookie.proxyUserId,
      });
    } else {
      return await res.code(401).send({
        code: 'UNAUTHORIZED',
        message: 'INVALID_REFRESH_TOKEN',
      });
    }
    return await res.code(204).send();
  } catch (err) {
    if (err instanceof Error) {
      req.log.error({
        eventName: 'auth.refresh.failed',
        msg: err.message,
        stack: err.stack,
        name: err.name,
        cause: err.cause,
      });
    } else {
      req.log.error({
        eventName: 'auth.refresh.failed',
        err,
      });
    }
    return res.code(500).send({ code: 'INTERNAL_SERVER_ERROR' });
  }
};
