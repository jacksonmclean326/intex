// Lets the field app check whether a queued report reached the server.
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import { fieldEntryTable } from '../../../db/schema/project';
import { authorizedProcedure } from '../trpc';

export const fieldReportReceipt = authorizedProcedure
  .meta({ requiredPermissions: ['make_field_changes'] })
  .input(z.uuid())
  .query(async ({ input, ctx }) => {
    const [report] = await db
      .select({ id: fieldEntryTable.id, status: fieldEntryTable.review_status })
      .from(fieldEntryTable)
      .where(
        and(
          eq(fieldEntryTable.id, input),
          eq(fieldEntryTable.fieldOperatorId, ctx.userId)
        )
      );
    return report ?? null;
  });
