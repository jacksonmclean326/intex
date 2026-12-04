// A lightweight health check for the running server.
import { RouteHandlerMethod } from 'fastify';

/**
 * Handles the system health endpoint.
 *
 * Responds with a simple status message indicating that the system is operational.
 */
export const healthHandler: RouteHandlerMethod = (_req, res) => {
  return res.send({ msg: 'All good!' });
};
