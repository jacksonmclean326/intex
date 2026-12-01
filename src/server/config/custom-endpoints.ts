// fhss-config-file

import { FastifyInstance } from 'fastify';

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
// eslint-disable-next-line @typescript-eslint/no-empty-function, @typescript-eslint/no-unused-vars
export async function customEndpoints(app: FastifyInstance): Promise<void> {}
