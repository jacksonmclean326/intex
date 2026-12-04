// Validates and saves the editable About page content.
import { z } from 'zod';
import db from '../../../db';
import { pageTable } from '../../../db/schema/core';
import {
  ABOUT_PAGE_CONTENT_ORDER,
  ABOUT_PAGE_ROUTE,
  aboutPageContentSchema,
} from '../../../shared/about-page';
import { authorizedProcedure } from '../trpc';

export const saveAboutPage = authorizedProcedure
  .meta({ requiredPermissions: ['edit_pages'] })
  .input(z.object({ content: aboutPageContentSchema }))
  .output(z.object({ saved: z.literal(true) }))
  .mutation(async ({ input: { content } }) => {
    await db
      .insert(pageTable)
      .values({
        route: ABOUT_PAGE_ROUTE,
        order: ABOUT_PAGE_CONTENT_ORDER,
        text: JSON.stringify(content),
      })
      .onConflictDoUpdate({
        target: [pageTable.route, pageTable.order],
        set: { text: JSON.stringify(content) },
      });

    return { saved: true };
  });
