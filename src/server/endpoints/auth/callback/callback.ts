// fhss-synced-file

import { RouteHandlerMethod } from 'fastify';
import { forceRelativeUri } from '../../../utils/urls/urls';
import { getRoleHomePage } from '../../../../utils/home-page/get-role-home-page';
import { getByuAccount } from '../../../services/system/byu-account/byu-account';
import { customOnLogin } from '../../../config/custom-on-login';
import { setAuthCookie } from '../../../services/system/auth/auth';
import {
  getTransactionCookie,
  verifyResponse,
} from '../../../services/system/oidc/oidc';
import { getEnv } from '../../../../env';
import db from '../../../../db';
import { userTable } from '../../../../db/schema/user';

const ssoEvent = {
  BASE: 'auth.sso',
  STARTED: 'auth.sso.started',
  SUCCEEDED: 'auth.sso.succeeded',
  FAILED: 'auth.sso.failed',
} as const;

/**
 * SSO callback route handler for processing SAML authentication responses.
 */
export const authCallbackHandler: RouteHandlerMethod = async (req, res) => {
  const logger = req.log;

  try {
    const transaction = getTransactionCookie(req, res);
    const currentUrl = new URL(req.originalUrl, getEnv().SELF_URL);
    const byuId = await verifyResponse(currentUrl, transaction);

    const byuRes = await getByuAccount('byu_id', byuId);
    if (!byuRes.ok) throw new Error("Error getting the user's BYU account");
    const byu = byuRes.value;
    if (!byu) throw new Error('User BYU account not found');

    const data = { ...byu, lastLogin: new Date() };
    const [user] = await db
      .insert(userTable)
      .values(data)
      .onConflictDoUpdate({ target: userTable.netId, set: data })
      .returning();

    if (!user) throw new Error('Failed to upsert user');

    const customRedirect = await customOnLogin(user);
    const nextUri = forceRelativeUri(transaction.next);
    const homePage = getRoleHomePage(user.roles);

    await setAuthCookie(res, 'access', user.id);
    await setAuthCookie(res, 'refresh', user.id);

    return await res.redirect(customRedirect ?? nextUri ?? homePage ?? '/');
  } catch (err) {
    if (err instanceof Error) {
      logger.error({
        eventName: ssoEvent.FAILED,
        msg: err.message,
        stack: err.stack,
        name: err.name,
        cause: err.cause,
      });
    } else {
      logger.error({
        eventName: ssoEvent.FAILED,
        err,
      });
    }
    return res.redirect('/auth-error');
  }
};
