// fhss-synced-file

import 'dotenv/config';
import {
  FastifyServerOptions,
  onRequestHookHandler,
  onResponseHookHandler,
  LogController,
} from 'fastify';
import pino from 'pino';
import pretty from 'pino-pretty';
import { context } from '@opentelemetry/api';
import { AnyValueMap, logs, SeverityNumber } from '@opentelemetry/api-logs';
import { FastifyChildLoggerFactory } from 'fastify/types/logger';
import { checkTestEnv } from '../../../env';

const otelLogger = logs.getLogger('pino');

function toSeverityNumber(level: number): SeverityNumber {
  if (level >= 60) return SeverityNumber.FATAL;
  if (level >= 50) return SeverityNumber.ERROR;
  if (level >= 40) return SeverityNumber.WARN;
  if (level >= 30) return SeverityNumber.INFO;
  if (level >= 20) return SeverityNumber.DEBUG;
  return SeverityNumber.TRACE;
}

function toSeverityText(level: number): string {
  if (level >= 60) return 'FATAL';
  if (level >= 50) return 'ERROR';
  if (level >= 40) return 'WARN';
  if (level >= 30) return 'INFO';
  if (level >= 20) return 'DEBUG';
  return 'TRACE';
}

const pinoOtelHooks: pino.LoggerOptions['hooks'] = {
  streamWrite(s) {
    const stream = JSON.parse(s) as AnyValueMap;
    const { level, msg, eventName, ...attributes } = stream;

    otelLogger.emit({
      severityNumber: toSeverityNumber(typeof level === 'number' ? level : 0),
      severityText: toSeverityText(typeof level === 'number' ? level : 0),
      body: msg,
      attributes,
      eventName: typeof eventName === 'string' ? eventName : undefined,
      context: context.active(),
    });
    return s;
  },
};

function createLogger() {
  const environment = process.env['ENVIRONMENT'];
  const debug = process.env['DEBUG'];

  if (environment === 'ci') {
    return pino({ level: 'error' }, pino.multistream(pino.destination(2)));
  }

  if (checkTestEnv()) {
    return pino({ level: 'silent' });
  }

  // custom logs on dev
  if (environment === 'dev') {
    const ignoreBase = 'pid,hostname,reqId,remoteAddress,host,userAgent,';
    const ignore = debug ? ignoreBase : ignoreBase + 'stack';

    const prettyOptions: pretty.PrettyOptions = {
      translateTime: 'hh:mm:ss.l TT',
      ignore,
      messageFormat: (log, messageKey, levelLabel, { colors }) => {
        const message = log[messageKey];

        if (typeof message !== 'string') return '';

        if (message.startsWith('Incoming') || message.startsWith('Outgoing')) {
          return colors.gray(message);
        }
        return message;
      },
    };

    return pino(
      { level: debug ? 'trace' : 'info' },
      pino.multistream(
        [
          {
            level: 'trace',
            stream: pretty({ ...prettyOptions, destination: 1 }),
          },
          {
            level: 'error',
            stream: pretty({ ...prettyOptions, destination: 2 }),
          },
        ],
        { dedupe: true }
      )
    );
  }

  // logs on staging and prod
  return pino(
    { hooks: pinoOtelHooks, level: 'debug' },
    pino.multistream(
      [
        { level: 'trace', stream: pino.destination(1) },
        { level: 'error', stream: pino.destination(2) },
      ],
      { dedupe: true }
    )
  );
}

const logger = createLogger();

export function getBaseLogger() {
  return logger.child({ loggerType: 'base' });
}

// Fastify Child Logger Factory
// use to inject req parameters into the request child logger
const childLoggerFactory: FastifyChildLoggerFactory = (
  logger,
  bindings,
  opts,
  rawReq
) => {
  bindings['loggerType'] = 'fastify';
  bindings['method'] = rawReq.method;
  bindings['url'] = rawReq.url;
  bindings['userAgent'] = rawReq.headers['user-agent'];
  bindings['host'] = rawReq.headers.host;
  const forwardedFor = rawReq.headers['x-forwarded-for'];
  let remoteAddress: string | undefined;
  if (typeof forwardedFor === 'string') {
    remoteAddress = forwardedFor.split(',')[0]?.trim();
  } else if (Array.isArray(forwardedFor)) {
    remoteAddress = forwardedFor[0]?.trim();
  }
  bindings['remoteAddress'] = remoteAddress ?? rawReq.socket.remoteAddress;
  return logger.child(bindings, opts);
};

export function createFastifyLogOptions(): FastifyServerOptions {
  return process.env['ENVIRONMENT'] === 'ci'
    ? { logger: false }
    : {
        loggerInstance: logger,
        childLoggerFactory,
        logController: new LogController({ disableRequestLogging: true }),
      };
}

export const onRequestLog: onRequestHookHandler = (request, _reply, done) => {
  request.log.trace(`Incoming: ${request.method} ${request.url}`);
  done();
};

export const onResponseLog: onResponseHookHandler = (request, reply, done) => {
  request.log.trace(
    `Outgoing: ${request.method} ${request.url} → ${reply.statusCode} (${reply.elapsedTime.toFixed(2)} ms)`
  );
  done();
};
