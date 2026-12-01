import 'dotenv/config';
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import fastifyStatic from '@fastify/static';
import multipart from '@fastify/multipart';
import {
  fastifyTRPCPlugin,
  FastifyTRPCPluginOptions,
} from '@trpc/server/adapters/fastify';
import { appRouter } from './server/api/api.routes';
import { createContext } from './server/api/trpc';
import { cronJobFactories } from './server/cron/cron.jobs';
import { FEATURE_FLAGS } from './features';
import { getAuthMode, getEnv } from './env';
import { healthHandler } from './server/endpoints/system/health';
import { readyHandler } from './server/endpoints/system/ready';
import { customOnStart } from './server/config/custom-on-start';
import { customEndpoints } from './server/config/custom-endpoints';
import {
  createFastifyLogOptions,
  getBaseLogger,
  onRequestLog,
  onResponseLog,
} from './server/utils/logger/logger';
import z, { ZodError } from 'zod';
import { sessionHandler } from './server/endpoints/auth/session/session';
import { validateEnabledClients } from './server/clients/client.checks';
import {
  createDevProxySession,
  devProxyPage,
  devProxyUserSelectionSchema,
  isDevProxyEnabled,
  listDevProxyUsers,
} from './server/endpoints/auth/dev-proxy/dev-proxy';

/**
 * Fastify application creation
 */
const app = Fastify({
  ...createFastifyLogOptions(),
});
app.register(cookie);
app.register(formbody);
app.register(multipart, {
  limits: {
    fileSize: 100 * 1024 * 1024,
  },
});

app.addHook('onRequest', onRequestLog);
app.addHook('onResponse', onResponseLog);

/**
 * Serve static files from /browser of built app.
 */
if (isMainModule(import.meta.url)) {
  const serverDistFolder = dirname(fileURLToPath(import.meta.url));
  const browserDistFolder = resolve(serverDistFolder, '../browser');
  app.register(fastifyStatic, {
    root: browserDistFolder,
    prefix: '/',
    wildcard: false,
    index: false,
    maxAge: '1y',
  });
}

/**
 * Add tRPC Adapter
 */
export type AppRouter = typeof appRouter;
app.register(fastifyTRPCPlugin, {
  prefix: '/api',
  trpcOptions: {
    router: appRouter,
    createContext,
    onError({ error, ctx, req }): void {
      // trigger a token refresh
      if (error.message === 'INVALID_ACCESS_TOKEN') return;

      // prettify zod errors and log them
      if (error.cause instanceof ZodError) {
        const logger = ctx?.log ?? req.log;
        logger.warn({
          eventName: 'trpc.error.zod',
          msg: z.prettifyError(error.cause),
          code: error.code,
        });
      }
    },
  } satisfies FastifyTRPCPluginOptions<AppRouter>['trpcOptions'],
});

/**
 * Register HTTP endpoints
 */
app.get('/sys/features', () => FEATURE_FLAGS);
app.get('/sys/auth-config', () => {
  const env = getEnv();
  return {
    mode: getAuthMode(),
    domain: env.COGNITO_DOMAIN,
    clientId: env.COGNITO_CLIENT_ID,
    redirectUri: env.COGNITO_REDIRECT_URI,
    logoutUri: env.COGNITO_LOGOUT_URI,
  };
});
app.get('/sys/health', healthHandler);
app.get('/sys/ready', readyHandler);
app.get('/auth/session', sessionHandler);
app.get('/auth/dev-proxy', async (_req, res) => {
  if (!isDevProxyEnabled()) return res.code(404).send({ code: 'NOT_FOUND' });
  return res
    .header('Cache-Control', 'no-store')
    .type('text/html; charset=utf-8')
    .send(devProxyPage);
});
app.get('/auth/dev-proxy/users', async (_req, res) => {
  if (!isDevProxyEnabled()) return res.code(404).send({ code: 'NOT_FOUND' });
  return res
    .header('Cache-Control', 'no-store')
    .send(await listDevProxyUsers());
});
app.post('/auth/dev-proxy/session', async (req, res) => {
  if (!isDevProxyEnabled()) return res.code(404).send({ code: 'NOT_FOUND' });
  const selection = devProxyUserSelectionSchema.safeParse(req.body);
  if (!selection.success) {
    return res.code(400).send({ code: 'INVALID_USER_SELECTION' });
  }

  const session = await createDevProxySession(selection.data.userId);
  if (!session) return res.code(404).send({ code: 'USER_NOT_FOUND' });
  return res.header('Cache-Control', 'no-store').send(session);
});
app.register(customEndpoints);

/**
 * Handle all other requests by rendering the Angular application.
 */
const angularApp = new AngularNodeAppEngine();
app.get('/*', async (req, res) => {
  try {
    const ssrResponse = await angularApp.handle(req.raw);
    if (ssrResponse) {
      await writeResponseToNodeResponse(ssrResponse, res.raw);
    } else {
      res.callNotFound();
    }
  } catch (err) {
    req.log.error(err);
    res.code(500);
  }
});

/**
 * Start the server if running built app.
 */
if (isMainModule(import.meta.url)) {
  // Custom setup and checks
  try {
    getEnv();
    validateEnabledClients();
    await customOnStart();
  } catch (error) {
    getBaseLogger().fatal(error);
    process.exit(1);
  }

  cronJobFactories.forEach(jobFactory => {
    jobFactory().start();
  });

  app.listen({ port: getEnv().PORT, host: '0.0.0.0' }, err => {
    if (err) {
      getBaseLogger().fatal(err);
      process.exit(1);
    }
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(async (req, res) => {
  await app.ready();
  app.server.emit('request', req, res);
});
