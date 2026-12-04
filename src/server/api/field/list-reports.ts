// Loads field reports for the staff review and editing screens.
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import { fieldEntryTable, projectTable } from '../../../db/schema/project';
import { authorizedProcedure } from '../trpc';

export const listFieldReports = authorizedProcedure
  .meta({ requiredPermissions: ['make_field_changes'] })
  .input(z.object({}))
  .query(({ ctx }) =>
    db
      .select({
        id: fieldEntryTable.id,
        projectName: projectTable.name,
        entryType: fieldEntryTable.entryType,
        date: fieldEntryTable.dateOfEntry,
        status: fieldEntryTable.review_status,
        note: sql<string | null>`left(${fieldEntryTable.note}, 120)`,
        replacesEntryId: fieldEntryTable.replacesEntryId,
        canCorrect: sql<boolean>`${fieldEntryTable.review_status} = 'rejected'
          AND NOT EXISTS (SELECT 1 FROM field_entry correction
          WHERE correction.replaces_entry_id = coalesce(${fieldEntryTable.replacesEntryId}, ${fieldEntryTable.id})
          AND correction.review_status IN ('pending', 'approved'))`,
      })
      .from(fieldEntryTable)
      .innerJoin(projectTable, eq(projectTable.id, fieldEntryTable.projectId))
      .where(and(eq(fieldEntryTable.fieldOperatorId, ctx.userId)))
      .orderBy(desc(fieldEntryTable.createdAt))
      .limit(200)
  );
