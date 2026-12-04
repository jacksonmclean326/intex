// Startup checks report which connected services are ready to use.
import { CLIENT_PROVIDERS } from '../config/clients';

export function validateEnabledClients() {
  for (const client of CLIENT_PROVIDERS) {
    client.validate();
  }
}

export async function pingEnabledClients() {
  for (const client of CLIENT_PROVIDERS) {
    await client.ping();
  }
}
