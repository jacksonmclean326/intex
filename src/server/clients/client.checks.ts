// fhss-synced-file

import { CLIENT_PROVIDERS } from '../config/clients';
import { getBaseLogger } from '../utils/logger/logger';

export function validateEnabledClients() {
  for (const client of CLIENT_PROVIDERS) {
    try {
      client.validate();
    } catch (error) {
      getBaseLogger().error({ client, msg: 'Validation failed', error });
      throw error;
    }
  }
}

export async function pingEnabledClients() {
  for (const client of CLIENT_PROVIDERS) {
    try {
      await client.ping();
    } catch (error) {
      getBaseLogger().error({ client, msg: 'Ping failed', error });
      throw error;
    }
  }
}
