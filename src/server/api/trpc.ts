import { initTRPC, TRPCError } from '@trpc/server';
import { CreateFastifyContextOptions } from '@trpc/server/adapters/fastify';
import superjson from 'superjson';
import { Feature, FEATURE_FLAGS } from '../../features';
import { effectivePermissions } from '../services/system/permission/permission';
import { trace, SpanStatusCode } from '@opentelemetry/api';
import { FastifyBaseLogger } from 'fastify';
import { verifyAccessToken } from '../services/system/auth/auth';
import db from '../../db';
import { Permission, userTable } from '../../db/schema/user';
import { eq } from 'drizzle-orm';

type Context = {
  log: FastifyBaseLogger;
  userId: string | undefined;
  user: typeof userTable.$inferSelect | undefined;
};
type Meta = {
  requiredPermissions?: Permission[];
  haveAll?: boolean;
  implementsFeature?: Feature;
};

export async function createContext({
  req,
}: CreateFastifyContextOptions): Promise<Context> {
  const token = await verifyAccessToken(req);
  const cognitoSub = token?.sub;
  const [user] = cognitoSub
    ? await db.select().from(userTable).where(eq(userTable.cognitoSub, cognitoSub))
    : [];
  const userId = user?.id;

  const log = req.log.child({ loggerType: 'trpc', userId, cognitoSub });
  return { log, userId, user };
}

const t = initTRPC.context<Context>().meta<Meta>().create({
  isDev: false,
  transformer: superjson,
});

export const router = t.router;

/**
 * OTEL middleware
 */
const tracer = trace.getTracer('trpc');
const tracingMiddleware = t.middleware(async ({ path, type, next }) => {
  return tracer.startActiveSpan(
    `trpc.${type}.${path}`,
    {
      attributes: {
        'trpc.path': path,
        'trpc.type': type,
      },
    },
    async span => {
      try {
        const result = await next();

        if (!result.ok) {
          span.recordException(result.error);
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: result.error.message,
          });
          span.setAttribute('trpc.error_code', result.error.code);
        } else {
          span.setStatus({ code: SpanStatusCode.OK });
        }

        return result;
      } catch (err) {
        span.recordException(err as Error);
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: err instanceof Error ? err.message : 'Unknown error',
        });
        throw err;
      } finally {
        span.end();
      }
    }
  );
});

const errorMiddleware = t.middleware(async ({ ctx, next }) => {
  const result = await next();
  if (result.ok) return result;

  const cause = result.error.cause;
  if (cause !== undefined) {
    ctx.log.error({
      eventName: 'trpc.error',
      msg: result.error.message,
      cause,
    });
    throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  }

  return result;
});

const procedure = t.procedure.use(tracingMiddleware).use(errorMiddleware);

/**
 * A tRPC middleware procedure that ensures the request is
 * for an enabled feature.
 */
export const publicProcedure = procedure.use(({ meta, next }) => {
  const feature = meta?.implementsFeature;

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (!feature) {
    return next();
  }

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (FEATURE_FLAGS[feature]) {
    return next();
  }

  throw new TRPCError({ code: 'NOT_FOUND' });
});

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
export const authorizedProcedure = authenticatedProcedure.use(
  ({ meta, ctx, next }) => {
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
  }
);
