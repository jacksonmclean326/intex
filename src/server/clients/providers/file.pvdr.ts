// fhss-synced-file

import z from 'zod';
import { defineClientProvider } from '../client.types';
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { NodeHttpHandler } from '@smithy/node-http-handler';

type FileClient = {
  client: S3Client;
  bucket: string;
};

const fileEnvSchema = z.object({
  STORAGE_ENDPOINT: z.string().min(1),
  STORAGE_ACCESS_KEY: z.string().min(1),
  STORAGE_SECRET_KEY: z.string().min(1),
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
    client = {
      client: new S3Client({
        credentials: {
          accessKeyId: env.STORAGE_ACCESS_KEY,
          secretAccessKey: env.STORAGE_SECRET_KEY,
        },

        region: env.STORAGE_REGION,
        endpoint: env.STORAGE_ENDPOINT,
        forcePathStyle: true,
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
