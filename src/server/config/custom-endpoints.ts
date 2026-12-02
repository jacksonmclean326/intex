import { FastifyInstance } from 'fastify';
import { workPhotoHandler } from '../endpoints/our-work/photo';

/**
 * This function allows developers to add custom endpoints
 * to the application.
 *
 * Look at the [fastify docs](https://fastify.dev/docs/latest/Reference/Plugins/) for more info
 *
 * @example
 * ```typescript
 * export async function customEndpoints(app: FastifyInstance): Promise<void> {
 *   app.get('/some-content', () => 'The content');
 * }
 *
 */
export function customEndpoints(app: FastifyInstance): Promise<void> {
  app.get('/work-photos/:fileKey', workPhotoHandler);
  return Promise.resolve();
}
