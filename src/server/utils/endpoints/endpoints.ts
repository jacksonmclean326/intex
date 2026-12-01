// fhss-synced-file

import { FastifyRequest, FastifyReply } from 'fastify';
import { verifyAuthCookie } from '../../services/system/auth/auth';
import { effectivePermissions } from '../../services/system/permission/permission';
import { Feature, FEATURE_FLAGS } from '../../../features';
import { Permission, userTable } from '../../../db/schema/user';
import db from '../../../db';
import { eq } from 'drizzle-orm';

declare module 'fastify' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface FastifyRequest {
    user: typeof userTable.$inferSelect | undefined;
  }
}

export async function authenticatedEndpoint(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const cookie = await verifyAuthCookie(request, 'access');

  if (!cookie) {
    reply.code(401).send('Unauthorized');
    return;
  }

  const { sub: userId } = cookie;
  const [user] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.id, userId));
  if (!user) {
    reply.code(403).send('Forbidden');
    return;
  }

  request.user = user;
  return user;
}

export function authorizedEndpoint(
  requiredPermissions: Permission[],
  haveAll?: boolean
) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await authenticatedEndpoint(request, reply);
    if (!user) return;

    const userPermissions = effectivePermissions(user.roles, user.permissions);

    const strat = haveAll ? 'every' : 'some';
    const hasRequiredPermission = requiredPermissions[strat](p =>
      userPermissions.has(p)
    );

    if (!hasRequiredPermission) {
      reply.code(403).send('Forbidden');
      return;
    }
  };
}

export function featureEndpoint(implementsFeature: Feature) {
  return async (_request: FastifyRequest, reply: FastifyReply) => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!FEATURE_FLAGS[implementsFeature]) {
      reply.code(404).send('Not Found');
    }
  };
}
