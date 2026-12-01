// fhss-synced-file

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
import { getEnv } from './env';
import { loginHandler } from './server/endpoints/auth/login/login';
import { logoutHandler } from './server/endpoints/auth/logout/logout';
import { authCallbackHandler } from './server/endpoints/auth/callback/callback';
import { proxyHandler } from './server/endpoints/auth/proxy/proxy';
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
import { refreshHandler } from './server/endpoints/auth/refresh/refresh';
import { sessionHandler } from './server/endpoints/auth/session/session';
import { validateEnabledClients } from './server/clients/client.checks';
import {
  passphraseHandler,
  passphraseMiddleware,
} from './server/endpoints/auth/passphrase/passphrase';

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
app.get('/sys/health', healthHandler);
app.get('/sys/ready', readyHandler);
app.get('/auth/passphrase', passphraseHandler);
app.get('/auth/login', loginHandler);
app.get('/auth/logout', logoutHandler);
app.get('/auth/proxy', proxyHandler);
app.get('/auth/session', sessionHandler);
app.post('/auth/refresh', refreshHandler);
app.get('/auth/callback', authCallbackHandler);
app.register(customEndpoints);

/**
 * Handle all other requests by rendering the Angular application.
 */
const angularApp = new AngularNodeAppEngine();
app.get('/*', async (req, res) => {
  try {
    if (!(await passphraseMiddleware(req, res))) return;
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
