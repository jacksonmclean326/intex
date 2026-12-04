// Registers the external service clients available to the server.
import { ClientProvider } from '../clients/client.types';
import { FileClientProvider } from '../clients/providers/file.pvdr';

/**
 * This is an array of client providers that your application uses.
 * To enable the use of a client, put it here.
 */
export const CLIENT_PROVIDERS: ClientProvider[] = [
  FileClientProvider,
  // EmailClientProvider,
];
