// fhss-synced-file

import z from 'zod';
import { customEnv } from './server/config/custom-env';
import { getBaseLogger } from './server/utils/logger/logger';

const urlOpts = { protocol: /^https?$/ };

function numSchema(defaultNum: number) {
  return z.preprocess(Number, z.number()).default(defaultNum);
}

export function checkTestEnv() {
  return (
    process.env['NODE_ENV'] === 'test' ||
    process.env['VITEST'] === 'true' ||
    process.env['PLAYWRIGHT'] === 'true' ||
    process.env['PLAYWRIGHT_TEST'] === '1'
  );
}

export type Env = z.infer<typeof envSchema>;
export const envSchema = customEnv
  .safeExtend({
    APP_NAME: z.string().min(1),
    ENVIRONMENT: z.literal(['dev', 'staging', 'prod', 'ci']),
    SELF_URL: z.url(urlOpts),
    NG_ALLOWED_HOSTS: z.string().min(1),
    PORT: numSchema(4000),

    // AUTH
    JWT_SECRET: z.string().min(1),
    OIDC_ISSUER_URL: z.url(urlOpts).optional(),
    OIDC_CLIENT_ID: z.string().optional(),
    OIDC_CLIENT_SECRET: z.string().optional(),
    ACCESS_TOKEN_TIMESPAN_SECONDS: numSchema(3600),
    REFRESH_TOKEN_TIMESPAN_SECONDS: numSchema(604800),

    // STAGING AUTH
    PASSPHRASE: z.string().optional(),
    PASSPHRASE_TOKEN_TIMESPAN_SECONDS: numSchema(604800),

    // Telemetry
    OTEL_EXPORTER_OTLP_ENDPOINT: z.url(urlOpts).optional(),
  })
  .refine(
    env => {
      return !(
        (env.ENVIRONMENT === 'staging' || env.ENVIRONMENT === 'prod') &&
        env.OTEL_EXPORTER_OTLP_ENDPOINT === undefined
      );
    },
    { error: `ENV var "OTEL_EXPORTER_OTLP_ENDPOINT" must be defined` }
  )
  .refine(
    env =>
      env.ENVIRONMENT !== 'prod' ||
      (env.OIDC_ISSUER_URL !== undefined &&
        env.OIDC_CLIENT_ID !== undefined &&
        env.OIDC_CLIENT_SECRET !== undefined),
    { error: `ENV vars "OIDC_*" must be defined` }
  )
  .refine(
    env => {
      const selfHost = new URL(env.SELF_URL).hostname;
      const allowed = env.NG_ALLOWED_HOSTS.split(',');
      return allowed.includes(selfHost);
    },
    { error: 'Hostname of "SELF_URL" should be included in "NG_ALLOWED_HOSTS"' }
  );

let cachedEnv: Env | undefined;
export function getEnv(): Env {
  if (!cachedEnv) {
    const { error, data } = envSchema.safeParse(process.env);
    if (error) {
      getBaseLogger().fatal({
        msg: 'Invalid env variables',
        eventName: 'sys.env.parse',
        issues: error.issues.map(i => {
          if (i.code === 'custom') return i.message;
          const key = i.path.join('.');
          if (i.code === 'invalid_type') return `${key}: missing`;
          const note = 'note' in i ? (i.note as string) : undefined;
          return `${key}: ${i.message}${note ? ` (${note})` : ''}`;
        }),
      });
      throw new Error('Invalid env variables');
    }
    cachedEnv = data;
  }
  return cachedEnv;
}
