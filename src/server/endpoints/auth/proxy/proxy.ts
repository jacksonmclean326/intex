// fhss-synced-file

import { RouteHandlerMethod } from 'fastify';
import { forceRelativeUri } from '../../../utils/urls/urls';
import { getRoleHomePage } from '../../../../utils/home-page/get-role-home-page';
import { getEnv } from '../../../../env';
import { customOnLogin } from '../../../config/custom-on-login';
import {
  clearAuthCookie,
  setAuthCookie,
  verifyAuthCookie,
} from '../../../services/system/auth/auth';
import pickerPage from './proxy.html?raw';
import db from '../../../../db';
import { eq } from 'drizzle-orm';
import { userTable } from '../../../../db/schema/user';

type Query = Partial<Record<string, string>>;
const proxyEvent = {
  BASE: 'auth.proxy',
  STARTED: 'auth.proxy.started',
  SUCCEEDED: 'auth.proxy.succeeded',
  FAILED: 'auth.proxy.failed',
} as const;

/**
 * A route handler for proxy authentication.
 * Handler expects net_id query parameter to specify user-to-proxy.
 */
export const proxyHandler: RouteHandlerMethod = async (req, res) => {
  const logger = req.log;
  logger.debug({
    eventName: proxyEvent.STARTED,
    msg: 'Proxy started',
    queryParams: req.query,
  });

  try {
    const onProd = getEnv().ENVIRONMENT === 'prod';
    const { net_id, next_uri } = req.query as Query;
    const nextUri = forceRelativeUri(next_uri);

    const refreshCookie = await verifyAuthCookie(req, 'refresh');

    const user =
      refreshCookie &&
      ((
        await db
          .select()
          .from(userTable)
          .where(eq(userTable.id, refreshCookie.sub))
      ).at(0) ??
        null);

    if (onProd) {
      if (!net_id || !user?.canProxyUntil || user.canProxyUntil < new Date()) {
        logger.error({
          eventName: proxyEvent.FAILED,
          msg: 'User not allowed to proxy',
          nextUri,
          userId: refreshCookie?.sub,
          userCanProxyUntil: user?.canProxyUntil,
          netIdToProxy: net_id,
        });
        return await res.redirect('/404');
      }
    } else if (!net_id) {
      const users = await db.select().from(userTable);
      return await res
        .type('text/html; charset=utf-8')
        .send(
          pickerPage
            .replace(/'INJECT USERS'/, JSON.stringify(users))
            .replace(/'INJECT NEXT_URI'/, JSON.stringify(nextUri))
        );
    }

    const [proxiedUser] = await db
      .select()
      .from(userTable)
      .where(eq(userTable.netId, net_id));
    if (!proxiedUser) return await res.redirect('/404');

    const customRedirect = await customOnLogin(proxiedUser);
    const homePage = getRoleHomePage(proxiedUser.roles);

    clearAuthCookie(res, 'refresh');
    await setAuthCookie(res, 'access', proxiedUser.id, {
      proxyUserId: user?.id,
    });

    if (onProd) {
      await setAuthCookie(res, 'proxy', proxiedUser.id, {
        proxyUserId: user?.id,
        exp: user?.canProxyUntil,
      });
    } else {
      await setAuthCookie(res, 'refresh', proxiedUser.id);
    }

    logger.info({
      eventName: proxyEvent.SUCCEEDED,
      userId: refreshCookie?.sub,
      proxiedUserId: proxiedUser.id,
      customRedirect,
      nextUri,
      homePage,
      msg: 'Successful proxy',
    });

    return await res.redirect(customRedirect ?? nextUri ?? homePage ?? '/');
  } catch (err) {
    if (err instanceof Error) {
      logger.error({
        eventName: proxyEvent.FAILED,
        msg: err.message,
        stack: err.stack,
        name: err.name,
        cause: err.cause,
      });
    } else {
      logger.error({
        eventName: proxyEvent.FAILED,
        err,
      });
    }
    return res.redirect('/auth-error');
  }
};
