// Creates the file storage client from the active environment settings.
import z from 'zod';
import { defineClientProvider } from '../client.types';
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { NodeHttpHandler } from '@smithy/node-http-handler';

type FileClient = {
  client: S3Client;
  bucket: string;
};

/**
 * STORAGE_ENDPOINT and the access keys are only needed for local development
 * (the SeaweedFS service in the devcontainer). On AWS they are left unset, so
 * the SDK signs requests with the Elastic Beanstalk instance role instead of
 * long-lived keys, and talks to real S3.
 */
const fileEnvSchema = z.object({
  STORAGE_ENDPOINT: z.string().min(1).optional(),
  STORAGE_ACCESS_KEY: z.string().min(1).optional(),
  STORAGE_SECRET_KEY: z.string().min(1).optional(),
  STORAGE_REGION: z.string().min(1),
  STORAGE_BUCKET: z.string().min(1),
});

function validate() {
  return fileEnvSchema.parse(process.env);
}

let client: FileClient | undefined;
function provide(): FileClient {
  if (!client) {
    const env = validate();

    // Custom endpoint (local SeaweedFS) needs path-style URLs; real S3 does not.
    const endpointOptions = env.STORAGE_ENDPOINT
      ? { endpoint: env.STORAGE_ENDPOINT, forcePathStyle: true }
      : {};

    // Fixed keys only when both are provided (local dev). Otherwise the SDK's
    // default credential chain picks up the instance role on Elastic Beanstalk.
    const credentialOptions =
      env.STORAGE_ACCESS_KEY && env.STORAGE_SECRET_KEY
        ? {
            credentials: {
              accessKeyId: env.STORAGE_ACCESS_KEY,
              secretAccessKey: env.STORAGE_SECRET_KEY,
            },
          }
        : {};

    client = {
      client: new S3Client({
        region: env.STORAGE_REGION,
        ...endpointOptions,
        ...credentialOptions,
        requestHandler: new NodeHttpHandler({
          connectionTimeout: 5_000,
          requestTimeout: 30_000,
          throwOnRequestTimeout: true,
        }),
      }),
      bucket: env.STORAGE_BUCKET,
    };
  }
  return client;
}

async function ping() {
  const { bucket, client } = provide();
  await client.send(
    new HeadBucketCommand({
      Bucket: bucket,
    })
  );
}

export const FileClientProvider = defineClientProvider({
  name: 'file',
  validate,
  provide,
  ping,
});
