// Validates and saves the editable homepage content.
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import db from '../../../db';
import { pageTable } from '../../../db/schema/core';
import {
  HOME_PAGE_CONTENT_ORDER,
  HOME_PAGE_ROUTE,
  homePageContentSchema,
} from '../../../shared/home-page';
import { authorizedProcedure } from '../trpc';

export const saveHomePage = authorizedProcedure
  .meta({ requiredPermissions: ['edit_pages'] })
  .input(z.object({ content: homePageContentSchema }))
  .output(z.object({ saved: z.literal(true) }))
  .mutation(async ({ ctx, input: { content } }) => {
    if (!ctx.user.roles.includes('admin')) {
      throw new TRPCError({ code: 'FORBIDDEN' });
    }

    const text = JSON.stringify(content);
    await db
      .insert(pageTable)
      .values({ route: HOME_PAGE_ROUTE, order: HOME_PAGE_CONTENT_ORDER, text })
      .onConflictDoUpdate({
        target: [pageTable.route, pageTable.order],
        set: { text },
      });

    return { saved: true };
  });
