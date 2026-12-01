import { CLIENT_PROVIDERS } from '../config/clients';

export function validateEnabledClients() {
  for (const client of CLIENT_PROVIDERS) {
    try {
      client.validate();
    } catch (error) {
      throw error;
    }
  }
}

export async function pingEnabledClients() {
  for (const client of CLIENT_PROVIDERS) {
    try {
      await client.ping();
    } catch (error) {
      throw error;
    }
  }
}
