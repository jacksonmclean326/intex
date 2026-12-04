// Shared tRPC setup for authorization, errors, and procedure defaults.
import { initTRPC, TRPCError } from '@trpc/server';
import { CreateFastifyContextOptions } from '@trpc/server/adapters/fastify';
import superjson from 'superjson';
import { effectivePermissions } from '../services/system/permission/permission';
import { verifyAccessToken } from '../services/system/auth/auth';
import { recordStaffMutation } from '../services/system/audit/audit';
import db from '../../db';
import { Permission, userTable } from '../../db/schema/user';
import { eq } from 'drizzle-orm';

type Context = {
  userId: string | undefined;
  user: typeof userTable.$inferSelect | undefined;
  ipAddress: string;
};
type Meta = {
  requiredPermissions?: Permission[];
  haveAll?: boolean;
};

export async function createContext({
  req,
}: CreateFastifyContextOptions): Promise<Context> {
  const token = await verifyAccessToken(req);
  const cognitoSub = token?.sub;
  const [user] = cognitoSub
    ? await db
        .select()
        .from(userTable)
        .where(eq(userTable.cognitoSub, cognitoSub))
    : [];
  const userId = user?.id;

  return { userId, user, ipAddress: req.ip };
}

const t = initTRPC.context<Context>().meta<Meta>().create({
  isDev: false,
  transformer: superjson,
});

export const router = t.router;

const errorMiddleware = t.middleware(async ({ next, path }) => {
  const result = await next();
  if (result.ok) return result;

  // Preserve expected tRPC errors such as input validation; only sanitize
  // unexpected server errors that carry an underlying cause.
  if (
    result.error.code === 'INTERNAL_SERVER_ERROR' &&
    result.error.cause !== undefined
  ) {
    const cause = result.error.cause;
    let databaseCause: unknown = cause;
    let databaseCode: string | undefined;
    let databaseMessage: string | undefined;
    for (let depth = 0; depth < 4; depth += 1) {
      if (typeof databaseCause !== 'object' || databaseCause === null) break;
      if ('code' in databaseCause && typeof databaseCause.code === 'string')
        databaseCode = databaseCause.code;
      if (
        'message' in databaseCause &&
        typeof databaseCause.message === 'string'
      )
        databaseMessage = databaseCause.message;
      if (!('cause' in databaseCause)) break;
      databaseCause = databaseCause.cause;
    }
    console.error('Unhandled tRPC procedure error', {
      path,
      causeName: cause instanceof Error ? cause.name : typeof cause,
      databaseCode,
      databaseMessage,
    });
    throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  }

  return result;
});

const procedure = t.procedure.use(errorMiddleware);

export const publicProcedure = procedure;

/**
 * A tRPC middleware procedure that ensures the request is authenticated.
 *
 * This procedure checks if a `userId` exists in the request context. If not, it throws an `UNAUTHORIZED` error.
 * It then verifies the existence of the user in the database using Drizzle. If the user is not found, it throws an `UNAUTHORIZED` error.
 */
export const authenticatedProcedure = publicProcedure.use(
  async ({ ctx, next }) => {
    if (!ctx.userId) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: 'INVALID_ACCESS_TOKEN',
      });
    }

    const [user] = await db
      .select()
      .from(userTable)
      .where(eq(userTable.id, ctx.userId));
    if (!user) {
      throw new TRPCError({ code: 'UNAUTHORIZED' });
    }

    return next({ ctx: { user, userId: user.id } });
  }
);

/**
 * A tRPC middleware procedure that enforces authorization based on user roles and required permissions.
 *
 * This procedure wraps `authenticatedProcedure` and checks if the current user possesses at least one of the
 * permissions specified in the `meta.requiredPermissions` array.
 */
export const authorizedProcedure = authenticatedProcedure
  .use(({ meta, ctx, next }) => {
    if (meta?.requiredPermissions === undefined) {
      throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
    }

    const userPermissions = effectivePermissions(
      ctx.user.roles,
      ctx.user.permissions
    );

    const strat = meta.haveAll ? 'every' : 'some';
    const hasRequiredPermission = meta.requiredPermissions[strat](p =>
      userPermissions.has(p)
    );

    if (!hasRequiredPermission) {
      throw new TRPCError({ code: 'FORBIDDEN' });
    }

    return next();
  })
  .use(async ({ ctx, type, path, getRawInput, next }) => {
    // Every successful staff mutation is written to the audit log here, so new
    // procedures are covered without extra code. Queries are not logged. The
    // change has already been saved, so a failed audit write is reported in the
    // server log rather than turned into an error for the user.
    const result = await next();
    if (type === 'mutation' && result.ok) {
      await recordStaffMutation(
        ctx.user,
        path,
        await getRawInput(),
        result.data
      );
    }
    return result;
  });
