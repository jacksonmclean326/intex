// Validates and saves the shared Our Work and pillar page content.
import { TRPCError } from '@trpc/server';
import db from '../../../db';
import { pageTable } from '../../../db/schema/core';
import {
  WORK_PAGE_CONTENT_ORDER,
  workPageSaveSchema,
} from '../../../shared/work-page-content';
import { authorizedProcedure } from '../trpc';

export const saveWorkPage = authorizedProcedure
  .meta({ requiredPermissions: ['edit_pages'] })
  .input(workPageSaveSchema)
  .mutation(async ({ ctx, input }) => {
    if (!ctx.user.roles.includes('admin')) {
      throw new TRPCError({ code: 'FORBIDDEN' });
    }

    const text = JSON.stringify(input.content);
    await db
      .insert(pageTable)
      .values({
        route: input.route,
        order: WORK_PAGE_CONTENT_ORDER,
        text,
      })
      .onConflictDoUpdate({
        target: [pageTable.route, pageTable.order],
        set: { text },
      });

    return { saved: true };
  });
