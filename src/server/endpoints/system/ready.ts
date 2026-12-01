// fhss-synced-file

import { RouteHandlerMethod } from 'fastify';
import { getBaseLogger } from '../../utils/logger/logger';
import { pingEnabledClients } from '../../clients/client.checks';
import db from '../../../db';
import { sql } from 'drizzle-orm';

/**
 * A route handler to check system readiness.
 *
 * The handler executes a simple SQL query
 * to verify database connectivity. If successful, it responds with a readiness message.
 * If the query fails, it logs the error and responds with a 500 status and error message.
 */
export const readyHandler: RouteHandlerMethod = async (req, res) => {
  try {
    await pingEnabledClients();

    if (process.env['DATABASE_URL']) {
      await db.execute(sql`SELECT 1`);
    }

    return await res.send({ msg: 'Ready to receive requests' });
  } catch (err) {
    getBaseLogger().error(err);
    return res.status(500).send({ msg: `Not ready.` });
  }
};
