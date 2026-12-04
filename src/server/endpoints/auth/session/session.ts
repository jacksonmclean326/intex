// Returns the current session details used by the browser auth service.
import { RouteHandlerMethod } from 'fastify';
import { verifyAccessToken } from '../../../services/system/auth/auth';
import { effectivePermissions } from '../../../services/system/permission/permission';
import db from '../../../../db';
import { userTable } from '../../../../db/schema/user';
import { eq } from 'drizzle-orm';

export const sessionHandler: RouteHandlerMethod = async (req, res) => {
  const claims = await verifyAccessToken(req);
  if (!claims) return res.code(401).send({ code: 'UNAUTHORIZED' });

  const [user] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.cognitoSub, claims.sub));
  if (!user) return res.code(403).send({ code: 'USER_NOT_AUTHORIZED' });

  return {
    id: user.id,
    cognitoSub: user.cognitoSub,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    roles: user.roles,
    effectivePermissions: Array.from(
      effectivePermissions(user.roles, user.permissions)
    ),
  };
};
