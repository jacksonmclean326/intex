// Validates and saves the editable Get Involved page content.
import { z } from 'zod';
import db from '../../../db';
import { pageTable } from '../../../db/schema/core';
import {
  GET_INVOLVED_PAGE_CONTENT_ORDER,
  GET_INVOLVED_PAGE_ROUTE,
  getInvolvedPageContentSchema,
} from '../../../shared/get-involved-page';
import { authorizedProcedure } from '../trpc';

export const saveGetInvolvedPage = authorizedProcedure
  .meta({ requiredPermissions: ['edit_pages'] })
  .input(z.object({ content: getInvolvedPageContentSchema }))
  .output(z.object({ saved: z.literal(true) }))
  .mutation(async ({ input: { content } }) => {
    const text = JSON.stringify(content);
    await db
      .insert(pageTable)
      .values({
        route: GET_INVOLVED_PAGE_ROUTE,
        order: GET_INVOLVED_PAGE_CONTENT_ORDER,
        text,
      })
      .onConflictDoUpdate({
        target: [pageTable.route, pageTable.order],
        set: { text },
      });

    return { saved: true };
  });
