// fhss-synced-file

import { defineClientProvider } from '../client.types';
import { ByuApiClient } from '../internal/byu-api/byu-api.client';
import { byuApiEnvSchema } from '../internal/byu-api/byu-api.types';

function validate() {
  return byuApiEnvSchema.parse(process.env);
}

let client: ByuApiClient | undefined;
function provide(): ByuApiClient {
  if (!client) {
    const env = validate();
    client = new ByuApiClient(env);
  }
  return client;
}

async function ping() {
  const res = await provide().ping();
  if (!res.ok) throw new Error(res.error);
}

export const ByuApiClientProvider = defineClientProvider({
  name: 'byu',
  validate,
  provide,
  ping,
});
