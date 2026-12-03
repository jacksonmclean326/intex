import { asc, eq, or, sql } from 'drizzle-orm';
import db from '../../../db';
import { fieldParticipantTable } from '../../../db/schema/project';
import {
  participantMatchSchema,
  participantSearchSchema,
} from '../../../shared/field-participant';
import { authorizedProcedure } from '../trpc';

export const findFieldParticipants = authorizedProcedure
  .meta({ requiredPermissions: ['make_field_changes'] })
  .input(participantSearchSchema)
  .output(participantMatchSchema.array())
  .query(({ input }) => {
    const term = input.toLowerCase();
    return db
      .select({
        code: fieldParticipantTable.code,
        displayName: fieldParticipantTable.displayName,
        username: fieldParticipantTable.username,
      })
      .from(fieldParticipantTable)
      .where(
        or(
          eq(fieldParticipantTable.code, input),
          sql`lower(${fieldParticipantTable.username}) = ${term}`,
          sql`lower(${fieldParticipantTable.email}) = ${term}`,
          sql`strpos(lower(${fieldParticipantTable.displayName}), ${term}) > 0`
        )
      )
      .orderBy(
        asc(fieldParticipantTable.displayName),
        asc(fieldParticipantTable.code)
      )
      .limit(10);
  });
